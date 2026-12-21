"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "@/app/pezu-admin/admin.module.css";

/**
 * BrandLogoIcon
 */
export function BrandLogoIcon({ size = 32, className }) {
  return (
    <img
      src="/logo.png"
      alt="Pezu Medics Logo Mark"
      width={size}
      height={size}
      className={className}
      style={{ objectFit: "contain", display: "inline-block", verticalAlign: "middle" }}
    />
  );
}

/**
 * Generic Placeholder Icon
 */
export function PlaceholderIcon({ size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

/**
 * Shared CMS Login Screen
 */
export function AdminLoginView({
  loginForm,
  setLoginForm,
  loginError,
  loginLoading,
  onSubmit,
}) {
  return (
    <main className={styles.loginContainer}>
      <div className={styles.loginCard}>
        <div className={styles.loginHeader}>
          <div className={styles.loginLogoIcon}>
            <BrandLogoIcon size={56} />
          </div>
          <h1 className={styles.loginTitle}>Pezu Medics CMS</h1>
          <p className={styles.loginSubtitle}>
            Sign in to manage product inventory, pricing (₦), descriptions, and media.
          </p>
        </div>

        {loginError && <div className={styles.errorMessage}>{loginError}</div>}

        <form onSubmit={onSubmit} className={styles.loginForm}>
          <div className={styles.formGroup}>
            <label htmlFor="login-identifier" className={styles.label}>
              Email or Username
            </label>
            <input
              id="login-identifier"
              type="text"
              className={styles.input}
              value={loginForm.identifier}
              onChange={(e) =>
                setLoginForm((prev) => ({ ...prev, identifier: e.target.value }))
              }
              placeholder="Enter email or username"
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="login-password" className={styles.label}>
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className={styles.input}
              value={loginForm.password}
              onChange={(e) =>
                setLoginForm((prev) => ({ ...prev, password: e.target.value }))
              }
              placeholder="••••••••"
              required
            />
          </div>

          <button type="submit" className={styles.loginBtn} disabled={loginLoading}>
            {loginLoading ? "Authenticating…" : "Sign In to Dashboard"}
          </button>
        </form>

        <Link href="/" className={styles.loginBackLink}>
          ← Back to Public Product Catalog
        </Link>
      </div>
    </main>
  );
}

/**
 * Shared CMS Header with navigation menu between Catalog and Image Approval.
 */
export function AdminHeader({ activeTab = "catalog", missingImagesCount = null, user, onLogout }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className={styles.adminNav} role="banner">
      <div className={`container ${styles.adminNavInner}`}>
        <div className={styles.navBrand}>
          <div style={{ color: "var(--color-accent)" }}>
            <BrandLogoIcon size={30} />
          </div>
          <div>
            <span className={styles.navBrandTitle}>Pezu Medics CMS</span>
          </div>
          <span className={styles.navBadge}>
            <span className={styles.badgePulse} />
            Live Sync
          </span>
        </div>

        {/* Desktop CMS Page Menu */}
        <nav className={styles.cmsMenuTabs} aria-label="CMS sections">
          <Link
            href="/pezu-admin"
            className={`${styles.cmsMenuTab} ${activeTab === "catalog" ? styles.cmsMenuTabActive : ""}`}
            id="cms-nav-catalog"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
              <line x1="12" y1="22.08" x2="12" y2="12" />
            </svg>
            Products Catalog
          </Link>

          <Link
            href="/pezu-admin/image-approval"
            className={`${styles.cmsMenuTab} ${activeTab === "image-approval" ? styles.cmsMenuTabActive : ""}`}
            id="cms-nav-image-approval"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            Image Approval
            {typeof missingImagesCount === "number" && missingImagesCount > 0 && (
              <span className={styles.cmsMenuCount} title={`${missingImagesCount} products missing images`}>
                {missingImagesCount}
              </span>
            )}
          </Link>
        </nav>

        {/* Desktop Nav Actions */}
        <div className={styles.navActions}>
          <Link href="/" target="_blank" className={styles.viewStoreBtn} title="Open Live Store in New Tab">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            View Store
          </Link>

          <button onClick={onLogout} className={styles.logoutBtn} title="Sign Out">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Sign Out
          </button>
        </div>

        {/* Mobile Hamburger Menu Toggle */}
        <button
          type="button"
          className={styles.hamburgerBtn}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          id="admin-mobile-menu-toggle"
        >
          {mobileMenuOpen ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className={styles.mobileNavDropdown} id="admin-mobile-menu-dropdown">
          <div className={styles.mobileNavStatus}>
            <span className={styles.mobileNavUser}>
              Signed in as <strong>{user?.username || user?.email || "Admin"}</strong>
            </span>
            <span className={styles.navBadge}>
              <span className={styles.badgePulse} />
              Live Sync
            </span>
          </div>

          <div className={styles.mobileNavActions}>
            <Link
              href="/pezu-admin"
              className={styles.mobileViewStoreBtn}
              style={activeTab === "catalog" ? { background: "#dbeafe", borderColor: "var(--color-accent)" } : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Products Catalog
            </Link>

            <Link
              href="/pezu-admin/image-approval"
              className={styles.mobileViewStoreBtn}
              style={activeTab === "image-approval" ? { background: "#dbeafe", borderColor: "var(--color-accent)" } : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Image Approval
              {typeof missingImagesCount === "number" && missingImagesCount > 0 ? ` (${missingImagesCount} missing)` : ""}
            </Link>

            <Link
              href="/"
              target="_blank"
              className={styles.mobileViewStoreBtn}
              onClick={() => setMobileMenuOpen(false)}
            >
              View Live Store
            </Link>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onLogout();
              }}
              className={styles.mobileLogoutBtn}
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

/**
 * Shared Toast List
 */
export function AdminToastList({ toasts }) {
  return (
    <div className={styles.toastWrap} aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`${styles.toast} ${t.type === "error" ? styles.toastError : styles.toastSuccess}`}
        >
          {t.type === "success" ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          )}
          {t.message}
        </div>
      ))}
    </div>
  );
}
