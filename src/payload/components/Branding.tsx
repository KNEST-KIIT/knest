import Link from 'next/link'
import React from 'react'

export const Logo = () => (
  <span className="knest-payload-brand">
    <img
      src="/images/knest_logo.png"
      alt="KNEST"
      className="knest-payload-logo knest-payload-logo--light"
    />
    <img
      src="/images/knest_logo_white.png"
      alt="KNEST"
      className="knest-payload-logo knest-payload-logo--dark"
    />
  </span>
)

export const Icon = () => (
  <img
    src="/images/knest_logo.png"
    alt="KNEST"
    className="knest-payload-icon"
  />
)

export const NavBrandHeader = () => (
  <div className="knest-nav-brand">
    <Link href="/admin" className="knest-nav-brand__link" aria-label="KNEST Content Management home">
      <img
        src="/images/knest_logo_white.png"
        alt="KNEST"
        className="knest-nav-brand__logo"
      />
      <span className="knest-nav-brand__tag">Editorial studio</span>
    </Link>
  </div>
)

export const StudioHeaderActions = () => (
  <div className="knest-header-studio">
    <span className="knest-header-studio__badge">Editorial studio</span>
    <Link href="/admin/overview" className="knest-header-studio__link">
      <span>Staff console</span>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="knest-header-studio__arrow" fill="none" stroke="currentColor" strokeWidth="1.75">
        <path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  </div>
)
