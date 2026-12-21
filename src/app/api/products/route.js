import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import { getProducts, saveProducts, deleteStoredImage } from "@/lib/storage";
import { DEFAULT_CATEGORY } from "@/lib/categories";
import { getVariantGroupKey, buildSearchQuery } from "@/lib/product-grouping";
import {
  getImageCandidatesManifest,
  saveImageCandidatesManifest,
} from "@/lib/image-candidates-storage";

function isImageUsedByOtherProduct(products, excludeId, imageUrl) {
  return products.some(
    (p) => String(p.id) !== String(excludeId) && p.image && p.image.trim() === imageUrl
  );
}

async function resetGroupApprovalIfUncovered(products, product) {
  try {
    const groupKey = getVariantGroupKey(product.name);
    const groupProducts = products.filter((p) => getVariantGroupKey(p.name) === groupKey);
    const missingProducts = groupProducts.filter((p) => !p.image || !p.image.trim());
    if (missingProducts.length === 0) return;

    const manifest = await getImageCandidatesManifest();
    const existing = manifest.groups?.[groupKey] || {};
    const targetForQuery = missingProducts[0] || product;
    const hasCandidates = Array.isArray(existing.candidates) && existing.candidates.length > 0;
    const allUncovered = missingProducts.length === groupProducts.length;

    manifest.groups[groupKey] = {
      ...existing,
      query: buildSearchQuery(targetForQuery.name, targetForQuery.category),
      ...(allUncovered ? { approvedUrl: null, approvedAt: null } : {}),
      status: hasCandidates ? "ready" : "pending",
    };
    await saveImageCandidatesManifest(manifest);
  } catch (err) {
    console.warn("Failed to reset candidate approval state:", err.message);
  }
}

/**
 * GET /api/products
 * Returns the current list of products from Vercel Blob or disk.
 */
export async function GET() {
  const products = await getProducts();
  return NextResponse.json(products, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0, s-maxage=0",
      "CDN-Cache-Control": "no-store",
      "Vercel-CDN-Cache-Control": "no-store",
      "Pragma": "no-cache",
      "Expires": "0",
    },
  });
}

/**
 * POST /api/products
 * Add a new product (Admin authenticated).
 */
export async function POST(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please log in." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, price, category, image, description } = body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "Product name is required." }, { status: 400 });
    }

    const numericPrice = parseFloat(price);
    if (isNaN(numericPrice) || numericPrice < 0) {
      return NextResponse.json(
        { error: "Price must be a valid positive number in Naira." },
        { status: 400 }
      );
    }

    const products = await getProducts();

    const newProduct = {
      id: String(Date.now()),
      name: name.trim(),
      price: numericPrice,
      category: (category && category.trim()) || DEFAULT_CATEGORY,
      description: (description && description.trim()) || "",
      image: image && image.trim() ? image.trim() : "",
    };

    // Prepend to top of catalog, ensuring unique IDs
    const cleanExisting = products.filter((p) => String(p.id) !== newProduct.id);
    const updatedProducts = [newProduct, ...cleanExisting];
    await saveProducts(updatedProducts);

    return NextResponse.json({ success: true, product: newProduct }, { status: 201 });
  } catch (error) {
    console.error("Error creating product:", error);
    return NextResponse.json(
      { error: `Failed to create product: ${error.message || "Storage error"}` },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/products
 * Update an existing product (Admin authenticated).
 */
export async function PUT(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please log in." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { id, name, price, category, image, description } = body;

    if (!id) {
      return NextResponse.json({ error: "Product ID is required for editing." }, { status: 400 });
    }

    if (!name || typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "Product name is required." }, { status: 400 });
    }

    const numericPrice = parseFloat(price);
    if (isNaN(numericPrice) || numericPrice < 0) {
      return NextResponse.json(
        { error: "Price must be a valid positive number in Naira." },
        { status: 400 }
      );
    }

    const products = await getProducts();
    const index = products.findIndex((p) => String(p.id) === String(id));

    if (index === -1) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const oldImage = products[index].image;
    const newImage = image !== undefined ? (image ? image.trim() : "") : oldImage || "";

    // Only delete the old file if no other variant/product still references it
    if (oldImage && oldImage !== newImage && !isImageUsedByOtherProduct(products, id, oldImage)) {
      await deleteStoredImage(oldImage);
    }

    const updatedProduct = {
      ...products[index],
      name: name.trim(),
      price: numericPrice,
      category: (category && category.trim()) || products[index].category || DEFAULT_CATEGORY,
      description: description !== undefined ? (description ? description.trim() : "") : products[index].description || "",
      image: newImage,
    };

    products[index] = updatedProduct;
    await saveProducts(products);

    if (oldImage && !newImage) {
      await resetGroupApprovalIfUncovered(products, updatedProduct);
    }

    return NextResponse.json({ success: true, product: updatedProduct });
  } catch (error) {
    console.error("Error updating product:", error);
    return NextResponse.json(
      { error: `Failed to update product: ${error.message || "Storage error"}` },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/products
 * Delete a product by ID (Admin authenticated).
 * Also completely deletes associated uploaded image file from Vercel Blob or disk.
 */
export async function DELETE(request) {
  if (!verifyAdminSession(request)) {
    return NextResponse.json({ error: "Unauthorized. Please log in." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    let id = searchParams.get("id");

    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = body.id;
    }

    if (!id) {
      return NextResponse.json({ error: "Product ID is required for deletion." }, { status: 400 });
    }

    const products = await getProducts();
    const productToDelete = products.find((p) => String(p.id) === String(id));

    if (!productToDelete) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    // Only delete uploaded image if no other variant/product still uses it
    if (productToDelete.image && !isImageUsedByOtherProduct(products, id, productToDelete.image)) {
      await deleteStoredImage(productToDelete.image);
    }

    const filteredProducts = products.filter((p) => String(p.id) !== String(id));
    await saveProducts(filteredProducts);

    if (productToDelete.image) {
      await resetGroupApprovalIfUncovered(filteredProducts, productToDelete);
    }

    return NextResponse.json({
      success: true,
      message: "Product and associated image completely deleted.",
      deletedId: id,
    });
  } catch (error) {
    console.error("Error deleting product:", error);
    return NextResponse.json(
      { error: `Failed to delete product: ${error.message || "Storage error"}` },
      { status: 500 }
    );
  }
}
