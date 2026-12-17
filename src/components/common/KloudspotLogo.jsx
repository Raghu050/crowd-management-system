import React from 'react';

/**
 * Kloudspot radar-pin mark + optional wordmark matching the official brand header.
 */
export function KloudspotLogo({ showText = true, height = 26 }) {
  return (
    <div className="d-inline-flex align-items-center gap-2 user-select-none">
      <svg
        width={height}
        height={height}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Outer pin/drop shape */}
        <path
          d="M18 3C11.373 3 6 8.373 6 15C6 22.8 15.2 31.2 17.3 33.05C17.7 33.4 18.3 33.4 18.7 33.05C20.8 31.2 30 22.8 30 15C30 8.373 24.627 3 18 3Z"
          fill="#FFFFFF"
        />
        {/* Signal arcs inside pin */}
        <path
          d="M12.5 14.5C12.5 11.462 14.962 9 18 9C21.038 9 23.5 11.462 23.5 14.5"
          stroke="#152E2C"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M15 15C15 13.343 16.343 12 18 12C19.657 12 21 13.343 21 15"
          stroke="#152E2C"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="18" cy="16.2" r="1.65" fill="#152E2C" />
      </svg>
      {showText && (
        <span
          style={{
            color: '#ffffff',
            fontWeight: 700,
            fontSize: `${Math.round(height * 0.72)}px`,
            letterSpacing: '-0.025em',
            lineHeight: 1,
          }}
        >
          kloudspot
        </span>
      )}
    </div>
  );
}

/**
 * Geometric wireframe mesh overlay used inside the sidebar and login card header.
 */
export function GeometricMeshOverlay({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 300 400"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g stroke="#5ea8a3" strokeWidth="0.9" strokeOpacity="0.48">
        <polygon points="-20,180 75,130 95,240" />
        <polygon points="75,130 190,175 95,240" />
        <polygon points="190,175 290,120 245,260" />
        <polygon points="95,240 190,175 245,260" />
        <polygon points="-20,180 95,240 30,340" />
        <polygon points="95,240 165,335 30,340" />
        <polygon points="95,240 245,260 165,335" />
        <polygon points="245,260 320,310 165,335" />
        <polygon points="30,340 165,335 110,430" />
        <polygon points="165,335 280,410 110,430" />
        <polygon points="120,40 230,20 190,175" />
        <polygon points="230,20 310,90 290,120" />
        <polygon points="75,130 120,40 190,175" />
      </g>
    </svg>
  );
}
