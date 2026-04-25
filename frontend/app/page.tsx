"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { ethers } from "ethers";
import gsap from "gsap";

// ─── CONFIG ──────────────────────────────────────────────────────────────────
const CONTRACT_ADDRESS = "0x08E034F041ac80FAdEd91C8ed18E3D8Ec89f6758";
const BACKEND_URL      = "http://localhost:3001/api";
const MINT_PRICE       = "0.002";
const TOKEN_ID         = 0; // ERC-1155 token ID

const ABI = [
  "function mint() external payable",
  "function balanceOf(address owner, uint256 id) view returns (uint256)",
  "function mintPrice() view returns (uint256)",
  "function getVisitCount(address) view returns (uint256)",
];

function ipfsToHttp(uri) {
  if (!uri) return null;
  return uri.replace("ipfs://", "https://gateway.pinata.cloud/ipfs/");
}

const SCREENS = {
  LANDING: "landing",
  NO_NFT:  "no_nft",
  MINTING: "minting",
  YACHT:   "yacht",
  MEMBER:  "member",
};

// Deterministic stars — no Math.random avoids hydration mismatch
const STARS = Array.from({ length: 100 }, (_, i) => ({
  left: ((i * 137.508 + 11) % 100).toFixed(2),
  top:  ((i * 91.74  + 7)  % 50).toFixed(2),
  r:    (0.5 + ((i * 29) % 100) / 80).toFixed(2),
  dur:  (1.8 + ((i * 13) % 90) / 14).toFixed(1),
  del:  ((i * 19) % 45 / 10).toFixed(1),
  op:   (0.15 + ((i * 41) % 100) / 320).toFixed(2),
}));

// ─── THE REAL FIX ─────────────────────────────────────────────────────────────
// Check ownership ON-CHAIN via balanceOf, not via backend.
// The "Already minted" revert fires when mint() is called by a wallet
// that already holds the token. The only way to guarantee we never call
// mint() for an existing holder is to ask the contract directly.
async function checkOwnership(provider, address) {
  try {
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
    const bal = await contract.balanceOf(address, TOKEN_ID);
    return BigInt(bal) > 0n;
  } catch (err) {
    console.error("balanceOf check failed:", err);
    return false; // fail-safe: never assume ownership
  }
}

// ─── YACHT SVG ───────────────────────────────────────────────────────────────
function YachtSVG({ w = 540, h = 280 }) {
  return (
    <svg width={w} height={h} viewBox="0 0 540 280" aria-hidden="true">
      {/* Water shadow */}
      <ellipse cx="270" cy="248" rx="210" ry="14" fill="rgba(0,20,50,0.35)" />
      {/* Main hull */}
      <path d="M55,195 L478,195 L512,162 L532,162 L506,222 L90,222 Z"
            fill="#07101a" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
      {/* Hull waterline stripe */}
      <path d="M72,210 L500,210" stroke="rgba(255,255,255,0.07)" strokeWidth="1.5" />
      {/* Deckhouse main */}
      <path d="M128,195 L128,136 L424,136 L458,195 Z" fill="#f2ede3" />
      <path d="M128,195 L128,136 L424,136 L458,195 Z"
            fill="none" stroke="rgba(180,170,150,0.25)" strokeWidth="0.8" />
      {/* Bridge upper */}
      <path d="M188,136 L188,108 L386,108 L406,136 Z" fill="#e8e2d8" />
      {/* Portholes */}
      {[162, 228, 298, 368].map((x, i) => (
        <g key={i}>
          <ellipse cx={x} cy="167" rx="13" ry="9"
                   fill="#0a1e30" stroke="rgba(255,255,255,0.1)" strokeWidth="0.8" />
          <ellipse cx={x} cy="167" rx="9" ry="6" fill="rgba(80,160,240,0.08)" />
        </g>
      ))}
      {/* Bridge windows */}
      {[218, 272, 326].map((x, i) => (
        <rect key={i} x={x} y="116" width="30" height="14" rx="2"
              fill="#0a1e30" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />
      ))}
      {/* Mast */}
      <line x1="285" y1="108" x2="285" y2="28" stroke="#c8b88a" strokeWidth="2.5" strokeLinecap="round" />
      {/* Boom */}
      <line x1="195" y1="74"  x2="340" y2="56" stroke="#c8b88a" strokeWidth="1.5" strokeLinecap="round" />
      {/* Radar */}
      <line x1="285" y1="28"  x2="285" y2="14" stroke="rgba(200,184,138,0.6)" strokeWidth="1.5" />
      <ellipse cx="285" cy="12" rx="11" ry="3" fill="none" stroke="rgba(200,184,138,0.4)" strokeWidth="1.2" />
      {/* Flag */}
      <polygon points="285,28 308,20 285,12" fill="rgba(220,210,185,0.85)" />
      {/* Deck rail */}
      <path d="M128,136 L458,136" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
    </svg>
  );
}

// ─── OCEAN BACKGROUND ─────────────────────────────────────────────────────────
function OceanBackground() {
  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 0, overflow: "hidden",
      background: "radial-gradient(ellipse at 20% 30%, #001828 0%, #000c18 50%, #000408 100%)",
      pointerEvents: "none",
    }}>
      {/* Moon */}
      <div style={{
        position: "absolute", top: "9%", right: "11%",
        width: 48, height: 48, borderRadius: "50%",
        background: "rgba(240,235,220,0.09)",
        boxShadow: "0 0 60px rgba(240,235,220,0.07)",
      }} />
      {/* Stars */}
      {STARS.map((s, i) => (
        <div key={i} style={{
          position: "absolute", left: `${s.left}%`, top: `${s.top}%`,
          width: `${s.r * 2}px`, height: `${s.r * 2}px`,
          borderRadius: "50%", background: "#fff", opacity: s.op,
          animation: `tw ${s.dur}s ease-in-out ${s.del}s infinite`,
        }} />
      ))}
      {/* Wave bands — pure CSS */}
      {[
        { bottom: 0,    h: "38%", gap: 44, c1: "rgba(12,60,108,0.25)",  c2: "rgba(20,80,138,0.15)", spd: "10s" },
        { bottom: "6%", h: "26%", gap: 34, c1: "rgba(18,75,130,0.35)", c2: "rgba(30,100,160,0.22)", spd: "14s", rev: true },
        { bottom: "2%", h: "18%", gap: 24, c1: "rgba(35,110,175,0.44)", c2: "rgba(55,135,200,0.3)",  spd: "8s" },
      ].map((w, i) => (
        <div key={i} style={{
          position: "absolute", bottom: w.bottom, left: "-6%", width: "115%", height: w.h,
          background: `repeating-linear-gradient(transparent 0px, transparent ${w.gap - 1}px, ${w.c1} ${w.gap}px, ${w.c2} ${w.gap + 1}px)`,
          animation: `wv ${w.spd} linear infinite ${w.rev ? "reverse" : ""}`,
        }} />
      ))}
      <style>{`
        @keyframes wv { 0% { transform: translateX(0); } 100% { transform: translateX(-10%); } }
        @keyframes tw { 0%,100% { opacity: 0.05; } 50% { opacity: 0.75; } }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

// ─── YACHT CINEMATIC ──────────────────────────────────────────────────────────
function YachtCinematic({ onComplete }) {
  const ctnRef   = useRef(null);
  const dockRef  = useRef(null);
  const gangRef  = useRef(null);
  const yachtRef = useRef(null);
  const f1Ref    = useRef(null);
  const f2Ref    = useRef(null);
  const f3Ref    = useRef(null);
  const w1Ref    = useRef(null);
  const w2Ref    = useRef(null);
  const w3Ref    = useRef(null);
  const subRef   = useRef(null);
  const hdRef    = useRef(null);
  const doneRef  = useRef(onComplete);

  useEffect(() => { doneRef.current = onComplete; }, [onComplete]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const finish = () => {
        if (!ctnRef.current) return;
        gsap.to(ctnRef.current, { opacity: 0, duration: 1.2, onComplete: () => doneRef.current?.() });
      };

      // Perpetual bobbing — destroyed by ctx.revert()
      gsap.to(yachtRef.current, { y: -14, duration: 2.6, repeat: -1, yoyo: true, ease: "sine.inOut" });

      const tl = gsap.timeline({ onComplete: finish });

      tl.set(ctnRef.current, { opacity: 0 })
        .set([f1Ref.current, f2Ref.current, f3Ref.current], { opacity: 0, x: -60 })
        .set(yachtRef.current, { x: -50 })

        // Fade in the scene
        .to(ctnRef.current, { opacity: 1, duration: 1.4 })

        // Figures walk toward gangway
        .to([f1Ref.current, f2Ref.current, f3Ref.current], {
            opacity: 1, x: 0, duration: 1.8, stagger: 0.25, ease: "power2.out",
          }, "+=0.3")

        // Figures board the yacht (disappear up the ramp)
        .to([f1Ref.current, f2Ref.current, f3Ref.current], {
            opacity: 0, y: -30, duration: 0.7, stagger: 0.12, ease: "power2.in",
          }, "+=0.5")

        // Gangway retracts
        .to(gangRef.current, {
            scaleX: 0, opacity: 0, duration: 0.8,
            transformOrigin: "right center", ease: "power3.in",
          }, "-=0.3")

        // DEPARTURE — dock exits left, yacht glides right
        .to(dockRef.current, { x: -450, opacity: 0, duration: 5, ease: "power3.in" }, "+=0.4")
        .to(yachtRef.current, { x: 110, duration: 5, ease: "power2.out" }, "<")
        .to(w1Ref.current,   { x: -90, duration: 5, ease: "sine.inOut" }, "<")
        .to(w2Ref.current,   { x:  70, duration: 5, ease: "sine.inOut" }, "<0.4")
        .to(w3Ref.current,   { x: -55, duration: 5, ease: "sine.inOut" }, "<0.6")

        // Welcome copy
        .fromTo(subRef.current, { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 1, ease: "power3.out" }, "-=2.5")
        .fromTo(hdRef.current,
            { opacity: 0, letterSpacing: "60px" },
            { opacity: 1, letterSpacing: "10px", duration: 2, ease: "power3.out" },
            "-=0.6")

        // Hold then auto-exit
        .to({}, { duration: 2.5 });

      const bail = setTimeout(() => { tl.kill(); finish(); }, 14_000);
      return () => clearTimeout(bail);
    }, ctnRef);

    return () => ctx.revert();
  }, []);

  const figStyle = {
    display: "flex", flexDirection: "column",
    alignItems: "center", position: "absolute", bottom: 0,
  };
  const Figure = ({ r, offset }) => (
    <div ref={r} style={{ ...figStyle, left: offset }}>
      <div style={{ width: 10, height: 10, borderRadius: "50%", background: "rgba(225,218,205,0.8)", marginBottom: 2 }} />
      <div style={{ width: 9, height: 34, borderRadius: "2px 2px 0 0", background: "rgba(195,188,174,0.65)" }} />
    </div>
  );

  return (
    <div ref={ctnRef} style={{ position: "fixed", inset: 0, zIndex: 500, background: "#000c18", overflow: "hidden" }}>
      <OceanBackground />

      {/* Dock */}
      <div ref={dockRef} style={{
        position: "absolute", left: 0, top: 0, width: 310, height: "100%",
        background: "linear-gradient(to right, #050505, #0b0b0b)",
        borderRight: "1px solid rgba(255,255,255,0.03)", zIndex: 15,
      }}>
        {Array.from({ length: 18 }, (_, i) => (
          <div key={i} style={{
            position: "absolute", bottom: `${28 + i * 2.1}%`,
            left: 0, right: 0, height: 1, background: "rgba(255,255,255,0.025)",
          }} />
        ))}
      </div>

      {/* SVG wave layers (sailing depth) */}
      <svg ref={w1Ref} style={{ position: "absolute", bottom: "20%", left: "-5%", width: "155%", opacity: 0.2 }} viewBox="0 0 1440 70">
        <path d="M0,35 C360,5 720,65 1080,35 C1260,15 1380,55 1440,35 L1440,70 L0,70 Z" fill="#1a5a8a" />
      </svg>
      <svg ref={w2Ref} style={{ position: "absolute", bottom: "13%", left: "-10%", width: "170%", opacity: 0.34 }} viewBox="0 0 1440 70">
        <path d="M0,42 C300,8 600,72 900,42 C1100,22 1300,72 1440,42 L1440,70 L0,70 Z" fill="#103a5a" />
      </svg>
      <svg ref={w3Ref} style={{ position: "absolute", bottom: "6%", left: "-6%", width: "148%", opacity: 0.5 }} viewBox="0 0 1440 70">
        <path d="M0,48 C200,12 400,68 720,48 C920,28 1200,78 1440,48 L1440,70 L0,70 Z" fill="#082a3e" />
      </svg>

      {/* Gangway */}
      <div ref={gangRef} style={{
        position: "absolute", left: "29.5%", top: "53%",
        width: 84, height: 5,
        background: "rgba(195,182,148,0.45)",
        borderRadius: 2, transform: "rotate(-7deg)",
        transformOrigin: "right center", zIndex: 20,
      }} />

      {/* Boarding figures */}
      <div style={{ position: "absolute", left: "26%", top: "54%", height: 48, zIndex: 25 }}>
        <Figure r={f1Ref} offset={0} />
        <Figure r={f2Ref} offset={18} />
        <Figure r={f3Ref} offset={34} />
      </div>

      {/* Yacht */}
      <div ref={yachtRef} style={{
        position: "absolute", left: "28%", top: "36%",
        transform: "translateY(-50%)", zIndex: 30,
        filter: "drop-shadow(0 24px 40px rgba(0,0,0,0.8))",
      }}>
        <YachtSVG w={580} h={300} />
      </div>

      {/* Welcome text */}
      <div style={{ position: "absolute", bottom: "8%", left: 0, right: 0, textAlign: "center", zIndex: 200, pointerEvents: "none" }}>
        <div ref={subRef} style={{
          fontSize: 11, letterSpacing: 9, opacity: 0, marginBottom: 10,
          color: "rgba(240,235,220,0.35)",
          fontFamily: "'Cormorant Garamond', serif", fontStyle: "italic",
        }}>
          welcome to the
        </div>
        <div ref={hdRef} style={{
          fontFamily: "'Cormorant Garamond', serif",
          fontSize: "clamp(30px, 7vw, 74px)",
          fontWeight: 700, letterSpacing: "10px", opacity: 0,
          color: "#f0ede8",
          textShadow: "0 0 60px rgba(255,255,255,0.05)",
        }}>
          OFFSHORE COLLECTIVE
        </div>
      </div>

      <button onClick={() => doneRef.current?.()} style={{
        position: "absolute", top: 24, right: 30, zIndex: 300,
        background: "rgba(255,255,255,0.04)", backdropFilter: "blur(10px)",
        border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.4)",
        padding: "8px 22px", borderRadius: 40, cursor: "pointer",
        fontSize: 10, letterSpacing: 3,
      }}>
        SKIP
      </button>
    </div>
  );
}
function DashboardNav({ account }) {
  const truncated = `${account.slice(0, 6)}...${account.slice(-4)}`;

  return (
    <nav style={{
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      height: "80px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0 60px",
      background: "rgba(0, 5, 10, 0.7)", // Deep ocean tint
      backdropFilter: "blur(20px)",
      borderBottom: "1px solid rgba(255, 255, 255, 0.05)",
      zIndex: 2000,
    }}>
      {/* Offshore Branding */}
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ 
          letterSpacing: "8px", 
          fontWeight: "200", 
          fontSize: "0.7rem", 
          color: "rgba(255,255,255,0.5)",
          marginBottom: "-4px" 
        }}>THE</span>
        <span style={{ letterSpacing: "5px", fontWeight: "800", fontSize: "1.2rem" }}>OFFSHORE COLLECTIVE</span>
      </div>

      {/* Wallet Status */}
      <div style={{ 
        display: "flex", 
        alignItems: "center", 
        gap: "12px", 
        padding: "10px 20px", 
        background: "rgba(255,255,255,0.03)", 
        borderRadius: "50px",
        border: "1px solid rgba(255,255,255,0.08)"
      }}>
        <div style={{ 
          width: "6px", 
          height: "6px", 
          background: "#c8b88a", // Matching the gold/sail accent
          borderRadius: "50%", 
          boxShadow: "0 0 10px rgba(200, 184, 138, 0.5)" 
        }} />
        <span style={{ fontSize: "0.85rem", fontWeight: "500", color: "#f0ede8", fontFamily: "monospace" }}>
          {truncated}
        </span>
      </div>
    </nav>
  );
}
// ─── MEMBER SCREEN ────────────────────────────────────────────────────────────
function MemberScreen({ account, status, metadata, onVisit, onSync, loading, message, showElitePopup, onCloseElite }) {
  const yachtRef = useRef(null);
  const panelRef = useRef(null);

  const visits  = status?.visits    || 0;
  const isElite = status?.isUnlocked || false;
  const imgSrc  = metadata?.image ? ipfsToHttp(metadata.image) : null;

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(yachtRef.current,
        { opacity: 0, x: 80 },
        { opacity: 1, x: 0, duration: 2.2, ease: "power3.out" });
      gsap.to(yachtRef.current, { y: -12, duration: 2.8, repeat: -1, yoyo: true, ease: "sine.inOut" });
      gsap.fromTo(panelRef.current,
        { opacity: 0, y: 30 },
        { opacity: 1, y: 0, duration: 1, ease: "power4.out", delay: 0.5 });
    });
    return () => ctx.revert();
  }, []);

  const glass = {
    background: "rgba(255,255,255,0.028)",
    backdropFilter: "blur(24px)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 20,
  };

  return (
    <div style={{ position: "relative", zIndex: 10, minHeight: "100vh" }}>
     <DashboardNav account={account} />
      {/* Yacht background */}
      <div ref={yachtRef} style={{
        position: "fixed", right: "-6%", bottom: "5%",
        opacity: 0, pointerEvents: "none", zIndex: 1,
        filter: "drop-shadow(0 30px 50px rgba(0,0,0,0.85))",
      }}>
        <YachtSVG w={660} h={340} />
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "45%", background: "linear-gradient(transparent, #000c18)" }} />
      </div>

      {/* Dashboard content */}
      <div ref={panelRef} style={{
        position: "relative", zIndex: 10, opacity: 0,
        minHeight: "100vh", padding: "64px 48px",
        display: "flex", alignItems: "center",
      }}>
        <div style={{ display: "flex", gap: 32, maxWidth: 900, width: "100%" }}>

          {/* NFT Card */}
          <div style={{ ...glass, width: 285, flexShrink: 0, overflow: "hidden", boxShadow: "0 32px 64px rgba(0,0,0,0.5)" }}>
            <div style={{
              padding: "13px 18px", borderBottom: "1px solid rgba(255,255,255,0.05)",
              display: "flex", justifyContent: "space-between", alignItems: "center",
            }}>
              <span style={{ fontSize: 9, letterSpacing: 4, color: "rgba(255,255,255,0.3)" }}>
                {isElite ? "ELITE MEMBER" : "ASSOCIATE"}
              </span>
              <span style={{ fontSize: 8, letterSpacing: 2, color: "rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.04)", padding: "3px 9px", borderRadius: 20 }}>
                SOULBOUND
              </span>
            </div>

            <div style={{ aspectRatio: "1/1", background: "#000810", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {imgSrc ? (
                <img src={imgSrc} alt="Your NFT" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <div style={{ textAlign: "center" }}>
                  <div style={{ width: 30, height: 30, margin: "0 auto 10px", border: "1px solid rgba(255,255,255,0.12)", borderTop: "1px solid rgba(255,255,255,0.55)", borderRadius: "50%", animation: "spin 1.2s linear infinite" }} />
                  <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.18)" }}>LOADING</div>
                </div>
              )}
            </div>

            <div style={{ padding: "18px 20px 22px" }}>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: "#f0ede8" }}>
                {metadata?.name || "Offshore Pass"}
              </div>
              {metadata?.description && (
                <div style={{ marginTop: 8, fontSize: 12, lineHeight: 1.7, color: "rgba(255,255,255,0.28)" }}>
                  {metadata.description}
                </div>
              )}
              <div style={{ marginTop: 12, fontSize: 9, letterSpacing: 1, color: "rgba(255,255,255,0.15)", fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {account}
              </div>
            </div>
          </div>

          {/* Dashboard */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18 }}>
            <div>
              <h2 style={{ margin: 0, fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(30px, 4vw, 54px)", fontWeight: 700, color: "#f0ede8", lineHeight: 1 }}>
                Welcome back.
              </h2>
              <p style={{ margin: "8px 0 0", fontSize: 10, letterSpacing: 4, color: "rgba(255,255,255,0.22)" }}>
                {isElite ? "ELITE COLLECTIVE MEMBER" : "ASSOCIATE MEMBER"}
              </p>
            </div>

            {/* Progress */}
            <div style={{ ...glass, padding: "24px 26px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
                <span style={{ fontSize: 10, letterSpacing: 3, color: "rgba(255,255,255,0.28)" }}>VOYAGE PROGRESS</span>
                <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, color: "#f0ede8", fontWeight: 700 }}>
                  {visits}<span style={{ opacity: 0.3, fontSize: 14 }}> / 5</span>
                </span>
              </div>
              <div style={{ height: 2, background: "rgba(255,255,255,0.06)", borderRadius: 2, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${Math.min((visits / 5) * 100, 100)}%`, background: "#fff", transition: "width 1s cubic-bezier(0.4,0,0.2,1)" }} />
              </div>
              <p style={{ margin: "12px 0 0", fontSize: 11, color: "rgba(255,255,255,0.2)", letterSpacing: 1 }}>
                {isElite ? "Elite status active · token fully evolved" : `${5 - visits} more visit${5 - visits !== 1 ? "s" : ""} to evolve`}
              </p>
            </div>

            {/* Stats */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {[{ label: "TIER", value: isElite ? "Elite" : "Associate" }, { label: "ACCESS", value: "Verified" }].map(({ label, value }) => (
                <div key={label} style={{ ...glass, padding: "18px 20px" }}>
                  <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.22)", marginBottom: 6 }}>{label}</div>
                  <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 18, color: "#f0ede8", fontWeight: 700 }}>{value}</div>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div style={{ ...glass, padding: "22px 24px" }}>
              <button onClick={onVisit} disabled={loading} style={{ width: "100%", padding: "15px", background: loading ? "rgba(255,255,255,0.08)" : "#fff", color: loading ? "rgba(255,255,255,0.3)" : "#000", border: "none", borderRadius: 40, fontWeight: 700, fontSize: 10, letterSpacing: 3, cursor: loading ? "not-allowed" : "pointer", fontFamily: "'Cormorant Garamond', serif", transition: "all 0.2s" }}>
                {loading ? "PROCESSING..." : "REGISTER THIS VISIT"}
              </button>
              <button onClick={onSync} disabled={loading} style={{ width: "100%", marginTop: 10, padding: "15px", background: "transparent", color: "rgba(255,255,255,0.32)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 40, fontWeight: 600, fontSize: 10, letterSpacing: 3, cursor: loading ? "not-allowed" : "pointer", fontFamily: "'Cormorant Garamond', serif", transition: "all 0.2s" }}>
                SYNC STATUS
              </button>
            </div>

            {message && (
              <div style={{ padding: "12px 18px", borderRadius: 14, fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: 1, background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.06)" }}>
                {message}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Elite popup */}
      {showElitePopup && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.94)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ ...glass, maxWidth: 460, width: "90%", padding: "52px 48px", textAlign: "center", boxShadow: "0 40px 80px rgba(0,0,0,0.6)" }}>
            <div style={{ fontSize: 9, letterSpacing: 6, color: "rgba(255,255,255,0.25)", marginBottom: 18 }}>STATUS UPGRADED</div>
            <h2 style={{ margin: "0 0 14px", fontFamily: "'Cormorant Garamond', serif", fontSize: 44, fontWeight: 700, color: "#f0ede8" }}>Elite Unlocked</h2>
            <p style={{ color: "rgba(255,255,255,0.32)", lineHeight: 1.7, fontSize: 14, marginBottom: 36 }}>
              Your soulbound token has evolved on-chain. Welcome to the inner circle.
            </p>
            <button onClick={onCloseElite} style={{ padding: "14px 44px", background: "#fff", color: "#000", border: "none", borderRadius: 40, fontWeight: 700, fontSize: 10, letterSpacing: 3, cursor: "pointer", fontFamily: "'Cormorant Garamond', serif" }}>
              CONTINUE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── LANDING ─────────────────────────────────────────────────────────────────
function LandingScreen({ onConnect }) {
  const titleRef = useRef(null);
  const btnRef   = useRef(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(titleRef.current, { opacity: 0, y: 48 }, { opacity: 1, y: 0, duration: 1.2, ease: "power4.out" });
      gsap.fromTo(btnRef.current,   { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.9, delay: 0.5, ease: "back.out(1.4)" });
    });
    return () => ctx.revert();
  }, []);

  return (
    <div style={{ position: "relative", zIndex: 10, minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <div style={{ position: "absolute", bottom: "4%", right: "2%", opacity: 0.1, pointerEvents: "none", filter: "drop-shadow(0 20px 30px rgba(0,0,0,0.9))" }}>
        <YachtSVG w={480} h={250} />
      </div>
      <div ref={titleRef} style={{ opacity: 0 }}>
        <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(64px, 15vw, 148px)", fontWeight: 700, lineHeight: 0.88, color: "#f0ede8", letterSpacing: "12px" }}>OFFSHORE</div>
        <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(36px, 7vw, 72px)", fontWeight: 300, lineHeight: 1, color: "rgba(240,237,232,0.45)", letterSpacing: "20px" }}>COLLECTIVE</div>
        <div style={{ marginTop: 28, fontSize: 9, letterSpacing: 7, color: "rgba(255,255,255,0.18)" }}>SOULBOUND · EVOLVING · ERC-1155</div>
      </div>
      <button ref={btnRef} onClick={onConnect} style={{ marginTop: 56, opacity: 0, padding: "16px 52px", background: "transparent", border: "1px solid rgba(255,255,255,0.18)", color: "rgba(255,255,255,0.6)", fontSize: 10, letterSpacing: 5, cursor: "pointer", borderRadius: 50, backdropFilter: "blur(10px)", fontFamily: "'Cormorant Garamond', serif", transition: "all 0.3s" }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.45)"; e.currentTarget.style.color = "#fff"; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.18)"; e.currentTarget.style.color = "rgba(255,255,255,0.6)"; }}>
        BOARD THE VESSEL
      </button>
    </div>
  );
}

// ─── NO NFT ───────────────────────────────────────────────────────────────────
function NoNftScreen({ onMint, loading, message }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(ref.current, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.8, ease: "power3.out" });
    });
    return () => ctx.revert();
  }, []);

  return (
    <div style={{ position: "relative", zIndex: 10, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div ref={ref} style={{ maxWidth: 420, width: "90%", opacity: 0, background: "rgba(4,12,22,0.85)", backdropFilter: "blur(28px)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 24, padding: "48px 40px", textAlign: "center", boxShadow: "0 40px 80px rgba(0,0,0,0.5)" }}>
        <div style={{ fontSize: 9, letterSpacing: 6, color: "rgba(255,255,255,0.22)", marginBottom: 18 }}>ACCESS REQUIRED</div>
        <h2 style={{ margin: "0 0 14px", fontFamily: "'Cormorant Garamond', serif", fontSize: 34, fontWeight: 700, color: "#f0ede8" }}>No Membership Found</h2>
        <p style={{ color: "rgba(255,255,255,0.28)", lineHeight: 1.8, fontSize: 13, marginBottom: 36 }}>
          Mint an Associate Pass to join the Offshore Collective and begin your voyage.
        </p>
        <button onClick={onMint} disabled={loading} style={{ width: "100%", padding: "15px", background: loading ? "rgba(255,255,255,0.08)" : "#fff", color: loading ? "rgba(255,255,255,0.3)" : "#000", border: "none", borderRadius: 40, fontWeight: 700, fontSize: 10, letterSpacing: 3, cursor: loading ? "not-allowed" : "pointer", fontFamily: "'Cormorant Garamond', serif", transition: "all 0.25s" }}>
          {loading ? "PROCESSING..." : `MINT ASSOCIATE PASS · ${MINT_PRICE} ETH`}
        </button>
        {message && <p style={{ marginTop: 18, fontSize: 11, color: "rgba(255,255,255,0.28)", letterSpacing: 1 }}>{message}</p>}
      </div>
    </div>
  );
}

// ─── MINTING ──────────────────────────────────────────────────────────────────
function MintingScreen() {
  return (
    <div style={{ position: "relative", zIndex: 10, minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <div style={{ width: 44, height: 44, marginBottom: 28, border: "1px solid rgba(255,255,255,0.1)", borderTop: "1px solid rgba(255,255,255,0.65)", borderRadius: "50%", animation: "spin 1.2s linear infinite" }} />
      <div style={{ fontSize: 10, letterSpacing: 5, color: "rgba(255,255,255,0.35)" }}>MINTING YOUR PASS</div>
      <div style={{ marginTop: 8, fontSize: 10, letterSpacing: 2, color: "rgba(255,255,255,0.16)" }}>confirming on-chain...</div>
    </div>
  );
}

// ─── ROOT ─────────────────────────────────────────────────────────────────────
export default function Home() {
  const [screen,         setScreen]         = useState(SCREENS.LANDING);
  const [account,        setAccount]        = useState("");
  const [status,         setStatus]         = useState(null);
  const [metadata,       setMetadata]       = useState(null);
  const [loading,        setLoading]        = useState(false);
  const [message,        setMessage]        = useState("");
  const [showElitePopup, setShowElitePopup] = useState(false);

  const fetchStatus = useCallback(async (addr) => {
    try {
      const res = await fetch(`${BACKEND_URL}/status/${addr}`);
      if (!res.ok) return null;
      const data = await res.json();
      setStatus(data);
      if (data.metadataUri) {
        const url = ipfsToHttp(data.metadataUri);
        if (url) {
          const meta = await fetch(url).then(r => r.json()).catch(() => null);
          if (meta) setMetadata(meta);
        }
      }
      return data;
    } catch { return null; }
  }, []);

  // ── Connect — NEVER calls mint(), routes purely on on-chain balance ─────────
  const connect = async () => {
    if (!window.ethereum) { setMessage("Please install MetaMask."); return; }
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);
      const addr     = accounts[0];
      setAccount(addr);

      // Ask the contract directly — backend cannot lie
      const owns = await checkOwnership(provider, addr);
      if (owns) {
        fetchStatus(addr); // background fetch for metadata
        setScreen(SCREENS.YACHT);
      } else {
        setScreen(SCREENS.NO_NFT);
      }
    } catch (err) {
      console.error("connect:", err);
      setMessage("Connection rejected.");
    }
  };

  // ── Mint — only reachable from NoNftScreen ────────────────────────────────
  const mint = async () => {
    if (loading) return;
    setLoading(true);
    setMessage("");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);

      // Second guard: re-check on-chain in case state is stale
      const alreadyOwns = await checkOwnership(provider, account);
      if (alreadyOwns) {
        fetchStatus(account);
        setScreen(SCREENS.YACHT);
        setLoading(false);
        return;
      }

      const signer   = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
      const price    = await contract.mintPrice();
      const tx       = await contract.mint({ value: price });

      setScreen(SCREENS.MINTING);
      await tx.wait();

      await fetchStatus(account);
      setScreen(SCREENS.YACHT);
    } catch (err) {
      console.error("mint:", err);
      const reason = err?.reason || err?.message || "Transaction failed.";
      setMessage(reason.length < 100 ? reason : "Transaction failed or was rejected.");
      setScreen(SCREENS.NO_NFT);
    }
    setLoading(false);
  };

  const recordVisit = useCallback(async () => {
    if (!account || loading) return;
    setLoading(true);
    setMessage("");
    try {
      const res  = await fetch(`${BACKEND_URL}/visit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: account }) });
      const data = await res.json();
      await fetchStatus(account);
      if (data.unlocked) setShowElitePopup(true);
      else setMessage("Visit recorded.");
    } catch { setMessage("Could not register visit."); }
    setLoading(false);
  }, [account, loading, fetchStatus]);

  const sync = useCallback(async () => {
    if (!account) return;
    setLoading(true);
    await fetchStatus(account);
    setMessage("Status synced.");
    setLoading(false);
  }, [account, fetchStatus]);

  const handleYachtDone = useCallback(() => {
    setScreen(SCREENS.MEMBER);
    if (account) {
      fetch(`${BACKEND_URL}/visit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: account }) })
        .then(r => r.json())
        .then(d => { fetchStatus(account); if (d.unlocked) setShowElitePopup(true); })
        .catch(() => fetchStatus(account));
    }
  }, [account, fetchStatus]);

  return (
    <div style={{ minHeight: "100vh", background: "#000c18", overflowX: "hidden", color: "#fff" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,700;1,300;1,400&display=swap');
        *, *::before, *::after { box-sizing: border-box; }
        body { margin: 0; }
      `}</style>
      <OceanBackground />
      {screen === SCREENS.LANDING && <LandingScreen onConnect={connect} />}
      {screen === SCREENS.NO_NFT  && <NoNftScreen onMint={mint} loading={loading} message={message} />}
      {screen === SCREENS.MINTING && <MintingScreen />}
      {screen === SCREENS.YACHT   && <YachtCinematic onComplete={handleYachtDone} />}
      {screen === SCREENS.MEMBER  && (
        <MemberScreen account={account} status={status} metadata={metadata} onVisit={recordVisit} onSync={sync} loading={loading} message={message} showElitePopup={showElitePopup} onCloseElite={() => setShowElitePopup(false)} />
      )}
    </div>
  );
}