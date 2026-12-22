import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pandas as pd
import streamlit as st
import streamlit.components.v1 as components
import yaml

from hygiene.autoconfig import explain_untouched, infer_config
from hygiene.config import DEFAULT_RULES_PATH, load_config
from hygiene.ingest import excel_sheets, load
from hygiene.pipeline import run
from hygiene.report import build_html
from hygiene.synth import generate

# ── Page config ──────────────────────────────────────────────────────────────
st.set_page_config(
    page_title="Data Hygiene Studio",
    page_icon="🧬",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ── Premium dark-mode CSS with glassmorphism & 3D effects ────────────────────
st.markdown(
    """
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');

/* ── Root variables ──────────────────────────────────────────── */
:root {
    --bg-primary: #0a0e1a;
    --bg-secondary: #111827;
    --bg-card: rgba(17, 24, 39, 0.65);
    --bg-glass: rgba(255,255,255,0.04);
    --border-glass: rgba(255,255,255,0.08);
    --accent-cyan: #06d6a0;
    --accent-blue: #4361ee;
    --accent-purple: #7209b7;
    --accent-pink: #f72585;
    --accent-orange: #fb8500;
    --accent-gold: #ffd60a;
    --text-primary: #f1f5f9;
    --text-secondary: #94a3b8;
    --text-muted: #64748b;
    --gradient-main: linear-gradient(135deg, #06d6a0 0%, #4361ee 50%, #7209b7 100%);
    --gradient-warm: linear-gradient(135deg, #f72585 0%, #fb8500 100%);
    --gradient-cool: linear-gradient(135deg, #4361ee 0%, #06d6a0 100%);
    --shadow-glow: 0 0 40px rgba(6,214,160,0.15), 0 0 80px rgba(67,97,238,0.08);
    --radius: 16px;
    --radius-sm: 10px;
}

/* ── Global ──────────────────────────────────────────── */
html, body, [data-testid="stAppViewContainer"] {
    background: var(--bg-primary) !important;
    color: var(--text-primary) !important;
    font-family: 'DM Sans', 'Inter', -apple-system, sans-serif !important;
}

h1, h2, h3, h4 {
    font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif !important;
    letter-spacing: -0.02em;
}

[data-testid="stAppViewContainer"] > .main {
    background: var(--bg-primary) !important;
}

[data-testid="stHeader"] {
    background: transparent !important;
}

/* ── Sidebar ─────────────────────────────────────────── */
[data-testid="stSidebar"] {
    background: linear-gradient(180deg, #0d1321 0%, #0a0e1a 100%) !important;
    border-right: 1px solid var(--border-glass) !important;
}

[data-testid="stSidebar"] .stMarkdown h2, [data-testid="stSidebar"] .stMarkdown h3 {
    background: var(--gradient-main);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    font-weight: 700 !important;
    letter-spacing: -0.02em;
}

[data-testid="stSidebar"] .stRadio > label,
[data-testid="stSidebar"] .stCheckbox > label {
    color: var(--text-secondary) !important;
    font-weight: 400 !important;
}

/* ── Glass cards ─────────────────────────────────────── */
.glass-card {
    background: var(--bg-glass);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius);
    padding: 28px;
    margin-bottom: 20px;
    box-shadow: var(--shadow-glow);
    transition: transform 0.4s cubic-bezier(.22,1,.36,1), box-shadow 0.4s ease;
}
.glass-card:hover {
    transform: translateY(-4px) scale(1.005);
    box-shadow: 0 0 60px rgba(6,214,160,0.2), 0 0 120px rgba(67,97,238,0.12);
}

/* ── Metric cards ────────────────────────────────────── */
.metric-container {
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
    margin: 20px 0 30px 0;
}
.metric-card {
    flex: 1;
    min-width: 160px;
    background: var(--bg-glass);
    backdrop-filter: blur(16px);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius);
    padding: 22px 20px;
    text-align: center;
    position: relative;
    overflow: hidden;
    transition: transform 0.35s cubic-bezier(.22,1,.36,1), box-shadow 0.35s ease;
}
.metric-card::before {
    content: '';
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 3px;
    border-radius: var(--radius) var(--radius) 0 0;
}
.metric-card:nth-child(1)::before { background: var(--gradient-cool); }
.metric-card:nth-child(2)::before { background: linear-gradient(90deg, #4361ee, #7209b7); }
.metric-card:nth-child(3)::before { background: linear-gradient(90deg, #06d6a0, #4361ee); }
.metric-card:nth-child(4)::before { background: var(--gradient-warm); }
.metric-card:nth-child(5)::before { background: linear-gradient(90deg, #ffd60a, #fb8500); }
.metric-card:hover {
    transform: translateY(-6px) rotateX(2deg);
    box-shadow: 0 20px 60px rgba(6,214,160,0.15);
}
.metric-card .metric-icon {
    font-size: 28px;
    margin-bottom: 8px;
    filter: drop-shadow(0 0 12px rgba(6,214,160,0.4));
}
.metric-card .metric-value {
    font-size: 32px;
    font-weight: 800;
    letter-spacing: -0.03em;
    background: var(--gradient-main);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    line-height: 1.1;
}
.metric-card .metric-label {
    font-size: 12px;
    font-weight: 500;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-top: 6px;
}
.metric-card .metric-delta {
    font-size: 13px;
    font-weight: 600;
    margin-top: 4px;
}
.metric-delta.positive { color: #06d6a0; }
.metric-delta.negative { color: #f72585; }
.metric-delta.neutral  { color: var(--text-muted); }

/* ── Hero section ────────────────────────────────────── */
.hero-section {
    position: relative;
    overflow: hidden;
    border-radius: 24px;
    padding: 50px 40px;
    margin-bottom: 32px;
    background: linear-gradient(135deg, rgba(10,14,26,0.95) 0%, rgba(17,24,39,0.9) 100%);
    border: 1px solid var(--border-glass);
}
.hero-bg {
    position: absolute;
    top: 0; left: 0; right: 0; bottom: 0;
    overflow: hidden;
    z-index: 0;
}
.hero-bg .orb {
    position: absolute;
    border-radius: 50%;
    filter: blur(80px);
    opacity: 0.4;
    animation: orbFloat 8s ease-in-out infinite;
}
.hero-bg .orb-1 { width: 300px; height: 300px; background: #4361ee; top: -60px; right: -40px; animation-delay: 0s; }
.hero-bg .orb-2 { width: 250px; height: 250px; background: #06d6a0; bottom: -80px; left: 10%; animation-delay: 2s; }
.hero-bg .orb-3 { width: 200px; height: 200px; background: #7209b7; top: 20%; right: 30%; animation-delay: 4s; }

@keyframes orbFloat {
    0%, 100% { transform: translate(0,0) scale(1); }
    33% { transform: translate(20px,-30px) scale(1.1); }
    66% { transform: translate(-15px,20px) scale(0.95); }
}

.hero-content {
    position: relative;
    z-index: 1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 40px;
}
.hero-text h1 {
    font-size: 48px !important;
    font-weight: 900 !important;
    letter-spacing: -0.04em !important;
    line-height: 1.1 !important;
    margin: 0 0 12px 0 !important;
    background: linear-gradient(135deg, #ffffff 0%, #06d6a0 40%, #4361ee 70%, #7209b7 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
}
.hero-text p {
    font-size: 17px;
    color: var(--text-secondary);
    line-height: 1.6;
    max-width: 520px;
    margin: 0;
}
.hero-badge {
    display: inline-block;
    padding: 5px 14px;
    border-radius: 20px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    margin-bottom: 16px;
    background: rgba(6,214,160,0.12);
    color: #06d6a0;
    border: 1px solid rgba(6,214,160,0.25);
}

/* ── 3D floating SVG ─────────────────────────────────── */
.hero-3d {
    perspective: 800px;
    flex-shrink: 0;
}
.hero-3d svg {
    animation: float3d 6s ease-in-out infinite;
    filter: drop-shadow(0 20px 60px rgba(6,214,160,0.25));
}
@keyframes float3d {
    0%, 100% { transform: rotateY(-8deg) rotateX(5deg) translateY(0); }
    50% { transform: rotateY(8deg) rotateX(-5deg) translateY(-18px); }
}

/* ── Particles ───────────────────────────────────────── */
.particle-field {
    position: absolute;
    top: 0; left: 0; right: 0; bottom: 0;
    overflow: hidden;
    z-index: 0;
}
.particle {
    position: absolute;
    width: 3px; height: 3px;
    background: rgba(6,214,160,0.6);
    border-radius: 50%;
    animation: particleRise linear infinite;
}
@keyframes particleRise {
    0% { transform: translateY(100%) scale(0); opacity: 0; }
    20% { opacity: 1; }
    80% { opacity: 1; }
    100% { transform: translateY(-100vh) scale(1); opacity: 0; }
}

/* ── Tabs ────────────────────────────────────────────── */
[data-testid="stTabs"] button {
    font-family: 'Inter', sans-serif !important;
    font-weight: 600 !important;
    font-size: 14px !important;
    color: var(--text-muted) !important;
    border: none !important;
    padding: 12px 24px !important;
    border-radius: var(--radius-sm) var(--radius-sm) 0 0 !important;
    transition: all 0.3s ease !important;
    background: transparent !important;
}
[data-testid="stTabs"] button:hover {
    color: var(--text-primary) !important;
    background: var(--bg-glass) !important;
}
[data-testid="stTabs"] button[aria-selected="true"] {
    color: #06d6a0 !important;
    background: var(--bg-glass) !important;
    border-bottom: 2px solid #06d6a0 !important;
}

/* ── Buttons ─────────────────────────────────────────── */
.stButton > button[kind="primary"],
.stButton > button[data-testid="stBaseButton-primary"] {
    background: var(--gradient-main) !important;
    border: none !important;
    border-radius: var(--radius-sm) !important;
    color: #fff !important;
    font-weight: 700 !important;
    font-size: 15px !important;
    padding: 14px 40px !important;
    letter-spacing: 0.02em;
    box-shadow: 0 8px 32px rgba(6,214,160,0.25) !important;
    transition: all 0.35s cubic-bezier(.22,1,.36,1) !important;
    text-transform: uppercase;
}
.stButton > button[kind="primary"]:hover,
.stButton > button[data-testid="stBaseButton-primary"]:hover {
    transform: translateY(-2px) scale(1.02) !important;
    box-shadow: 0 12px 48px rgba(6,214,160,0.35) !important;
}

.stDownloadButton > button {
    background: var(--bg-glass) !important;
    border: 1px solid var(--border-glass) !important;
    border-radius: var(--radius-sm) !important;
    color: var(--text-primary) !important;
    font-weight: 600 !important;
    transition: all 0.3s ease !important;
    backdrop-filter: blur(10px) !important;
}
.stDownloadButton > button:hover {
    border-color: #06d6a0 !important;
    box-shadow: 0 0 20px rgba(6,214,160,0.15) !important;
    transform: translateY(-2px) !important;
}

/* ── Data editor / dataframes ────────────────────────── */
[data-testid="stDataFrame"], [data-testid="stDataEditor"] {
    border-radius: var(--radius) !important;
    overflow: hidden;
    border: 1px solid var(--border-glass) !important;
}

/* ── Expanders ───────────────────────────────────────── */
[data-testid="stExpander"] {
    background: var(--bg-glass) !important;
    border: 1px solid var(--border-glass) !important;
    border-radius: var(--radius) !important;
    backdrop-filter: blur(10px);
}

/* ── Status widget ───────────────────────────────────── */
[data-testid="stStatusWidget"] {
    background: var(--bg-glass) !important;
    border: 1px solid var(--border-glass) !important;
    border-radius: var(--radius) !important;
}

/* ── Section headers ─────────────────────────────────── */
.section-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 32px 0 16px 0;
}
.section-header .section-icon {
    width: 40px; height: 40px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    background: var(--bg-glass);
    border: 1px solid var(--border-glass);
}
.section-header h3 {
    margin: 0 !important;
    font-size: 22px !important;
    font-weight: 700 !important;
    letter-spacing: -0.02em;
}

/* ── Download grid ───────────────────────────────────── */
.download-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
    margin-top: 16px;
}
.download-card {
    background: var(--bg-glass);
    backdrop-filter: blur(16px);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius);
    padding: 24px;
    text-align: center;
    transition: all 0.35s cubic-bezier(.22,1,.36,1);
}
.download-card:hover {
    transform: translateY(-4px);
    border-color: rgba(6,214,160,0.3);
    box-shadow: 0 12px 40px rgba(6,214,160,0.12);
}
.download-card .dl-icon {
    font-size: 36px;
    margin-bottom: 12px;
    filter: drop-shadow(0 0 12px rgba(6,214,160,0.3));
}
.download-card .dl-title {
    font-weight: 700;
    font-size: 15px;
    color: var(--text-primary);
    margin-bottom: 4px;
}
.download-card .dl-desc {
    font-size: 12px;
    color: var(--text-muted);
}

/* ── Pipeline stage badges ───────────────────────────── */
.stage-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 600;
    background: var(--bg-glass);
    border: 1px solid var(--border-glass);
    color: var(--text-secondary);
    margin: 3px 4px;
    transition: all 0.3s ease;
}
.stage-badge:hover {
    border-color: rgba(6,214,160,0.4);
    color: #06d6a0;
    box-shadow: 0 0 16px rgba(6,214,160,0.1);
}
.stage-num {
    width: 20px; height: 20px;
    border-radius: 50%;
    background: var(--gradient-cool);
    color: #fff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
}

/* ── Imputation winner badge ─────────────────────────── */
.winner-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 10px 22px;
    border-radius: 24px;
    font-size: 15px;
    font-weight: 700;
    background: rgba(6,214,160,0.12);
    border: 1px solid rgba(6,214,160,0.3);
    color: #06d6a0;
    margin: 8px 0;
}

/* ── Scrollbar ───────────────────────────────────────── */
::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.2); }

/* ── Alert overrides ─────────────────────────────────── */
[data-testid="stAlert"] {
    border-radius: var(--radius-sm) !important;
    border: 1px solid var(--border-glass) !important;
    backdrop-filter: blur(10px) !important;
}

/* ── Hide default Streamlit elements ─────────────────── */
#MainMenu { visibility: hidden; }
footer { visibility: hidden; }
</style>
""",
    unsafe_allow_html=True,
)

# ── 3D animated SVG for the hero section ─────────────────────────────────────
HERO_SVG = """
<svg width="280" height="280" viewBox="0 0 280 280" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#06d6a0;stop-opacity:0.9"/>
      <stop offset="50%" style="stop-color:#4361ee;stop-opacity:0.8"/>
      <stop offset="100%" style="stop-color:#7209b7;stop-opacity:0.7"/>
    </linearGradient>
    <linearGradient id="g2" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#f72585;stop-opacity:0.6"/>
      <stop offset="100%" style="stop-color:#fb8500;stop-opacity:0.4"/>
    </linearGradient>
    <filter id="glow">
      <feGaussianBlur stdDeviation="4" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="softglow">
      <feGaussianBlur stdDeviation="8" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <!-- Outer rotating ring -->
  <g transform="translate(140,140)">
    <circle cx="0" cy="0" r="120" fill="none" stroke="url(#g1)" stroke-width="1.5" stroke-dasharray="8 12" opacity="0.4">
      <animateTransform attributeName="transform" type="rotate" dur="20s" repeatCount="indefinite" from="0" to="360"/>
    </circle>
    <circle cx="0" cy="0" r="105" fill="none" stroke="url(#g1)" stroke-width="1" stroke-dasharray="4 8" opacity="0.25">
      <animateTransform attributeName="transform" type="rotate" dur="15s" repeatCount="indefinite" from="360" to="0"/>
    </circle>
  </g>

  <!-- Core crystal / data orb -->
  <g transform="translate(140,140)" filter="url(#softglow)">
    <!-- Hexagonal core shape -->
    <polygon points="0,-55 48,-27.5 48,27.5 0,55 -48,27.5 -48,-27.5" fill="url(#g1)" opacity="0.15" stroke="url(#g1)" stroke-width="1.5">
      <animateTransform attributeName="transform" type="rotate" dur="12s" repeatCount="indefinite" from="0" to="360"/>
    </polygon>
    <polygon points="0,-40 35,-20 35,20 0,40 -35,20 -35,-20" fill="url(#g1)" opacity="0.25" stroke="url(#g1)" stroke-width="1">
      <animateTransform attributeName="transform" type="rotate" dur="8s" repeatCount="indefinite" from="360" to="0"/>
    </polygon>

    <!-- Inner glowing sphere -->
    <circle cx="0" cy="0" r="28" fill="url(#g1)" opacity="0.3"/>
    <circle cx="0" cy="0" r="18" fill="#06d6a0" opacity="0.5">
      <animate attributeName="r" dur="3s" values="18;22;18" repeatCount="indefinite"/>
      <animate attributeName="opacity" dur="3s" values="0.5;0.8;0.5" repeatCount="indefinite"/>
    </circle>
  </g>

  <!-- Orbiting data particles -->
  <g transform="translate(140,140)">
    <circle cx="0" cy="-90" r="5" fill="#06d6a0" filter="url(#glow)" opacity="0.9">
      <animateTransform attributeName="transform" type="rotate" dur="6s" repeatCount="indefinite" from="0 0 0" to="360 0 0"/>
    </circle>
    <circle cx="80" cy="40" r="4" fill="#4361ee" filter="url(#glow)" opacity="0.8">
      <animateTransform attributeName="transform" type="rotate" dur="8s" repeatCount="indefinite" from="120 0 0" to="480 0 0"/>
    </circle>
    <circle cx="-70" cy="50" r="3.5" fill="#7209b7" filter="url(#glow)" opacity="0.7">
      <animateTransform attributeName="transform" type="rotate" dur="10s" repeatCount="indefinite" from="240 0 0" to="600 0 0"/>
    </circle>
    <circle cx="50" cy="-70" r="3" fill="#f72585" filter="url(#glow)" opacity="0.6">
      <animateTransform attributeName="transform" type="rotate" dur="7s" repeatCount="indefinite" from="60 0 0" to="420 0 0"/>
    </circle>
  </g>

  <!-- Data flow arrows (messy to clean) -->
  <g opacity="0.5">
    <line x1="30" y1="140" x2="80" y2="140" stroke="#f72585" stroke-width="2" stroke-dasharray="6 4">
      <animate attributeName="stroke-dashoffset" dur="1.5s" values="0;-30" repeatCount="indefinite"/>
    </line>
    <line x1="200" y1="140" x2="250" y2="140" stroke="#06d6a0" stroke-width="2" stroke-dasharray="6 4">
      <animate attributeName="stroke-dashoffset" dur="1.5s" values="0;-30" repeatCount="indefinite"/>
    </line>
  </g>

  <!-- Corner accent dots -->
  <circle cx="20" cy="20" r="2" fill="#4361ee" opacity="0.4"/>
  <circle cx="260" cy="20" r="2" fill="#06d6a0" opacity="0.4"/>
  <circle cx="20" cy="260" r="2" fill="#7209b7" opacity="0.4"/>
  <circle cx="260" cy="260" r="2" fill="#f72585" opacity="0.4"/>
</svg>
"""

# ── Particle field HTML ──────────────────────────────────────────────────────
PARTICLES_HTML = "".join(
    f'<div class="particle" style="left:{i * 7 % 97}%;animation-duration:{3 + i % 5}s;animation-delay:{i * 0.4}s;width:{2 + i % 3}px;height:{2 + i % 3}px;background:{"#06d6a0" if i % 3 == 0 else "#4361ee" if i % 3 == 1 else "#7209b7"};opacity:{0.3 + (i % 4) * 0.15};"></div>'
    for i in range(18)
)


# ── Helper: build metric cards HTML ──────────────────────────────────────────
def metric_cards_html(metrics):
    cards = []
    for icon, label, value, delta in metrics:
        delta_class = "positive" if delta and "+" in delta else "negative" if delta and "-" in delta else "neutral"
        delta_html = f'<div class="metric-delta {delta_class}">{delta}</div>' if delta else ""
        cards.append(
            f'<div class="metric-card">'
            f'<div class="metric-icon">{icon}</div>'
            f'<div class="metric-value">{value}</div>'
            f'<div class="metric-label">{label}</div>'
            f'{delta_html}'
            f'</div>'
        )
    return f'<div class="metric-container">{"".join(cards)}</div>'


# ── Pipeline stages badges ───────────────────────────────────────────────────
STAGES = [
    "Ingest", "Standardize", "Normalize", "Validate", "Quarantine",
    "Deduplicate", "Outliers", "Impute", "Score",
]


def stages_html():
    badges = ""
    for i, s in enumerate(STAGES, 1):
        badges += f'<span class="stage-badge"><span class="stage-num">{i}</span>{s}</span>'
    return badges


# ══════════════════════════════════════════════════════════════════════════════
#  HERO SECTION (rendered via components.html so SVG is not sanitized)
# ══════════════════════════════════════════════════════════════════════════════
_hero_html = f"""
<!DOCTYPE html>
<html>
<head>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');
* {{ margin:0; padding:0; box-sizing:border-box; }}
body {{ background:transparent; font-family:'Inter',sans-serif; overflow:hidden; }}
.hero-section {{
    position:relative; overflow:hidden; border-radius:24px; padding:50px 40px;
    background:linear-gradient(135deg,rgba(10,14,26,0.95) 0%,rgba(17,24,39,0.9) 100%);
    border:1px solid rgba(255,255,255,0.08);
}}
.hero-bg {{ position:absolute; top:0;left:0;right:0;bottom:0; overflow:hidden; z-index:0; }}
.orb {{ position:absolute; border-radius:50%; filter:blur(80px); opacity:0.4; animation:orbFloat 8s ease-in-out infinite; }}
.orb-1 {{ width:300px;height:300px;background:#4361ee;top:-60px;right:-40px; }}
.orb-2 {{ width:250px;height:250px;background:#06d6a0;bottom:-80px;left:10%;animation-delay:2s; }}
.orb-3 {{ width:200px;height:200px;background:#7209b7;top:20%;right:30%;animation-delay:4s; }}
@keyframes orbFloat {{
    0%,100% {{ transform:translate(0,0) scale(1); }}
    33% {{ transform:translate(20px,-30px) scale(1.1); }}
    66% {{ transform:translate(-15px,20px) scale(0.95); }}
}}
.particle-field {{ position:absolute;top:0;left:0;right:0;bottom:0;overflow:hidden;z-index:0; }}
.particle {{ position:absolute;width:3px;height:3px;background:rgba(6,214,160,0.6);border-radius:50%;animation:particleRise linear infinite; }}
@keyframes particleRise {{
    0% {{ transform:translateY(100%) scale(0);opacity:0; }}
    20% {{ opacity:1; }} 80% {{ opacity:1; }}
    100% {{ transform:translateY(-100vh) scale(1);opacity:0; }}
}}
.hero-content {{ position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;gap:40px; }}
.hero-text h1 {{
    font-size:48px;font-weight:900;letter-spacing:-0.04em;line-height:1.1;margin:0 0 12px 0;
    background:linear-gradient(135deg,#ffffff 0%,#06d6a0 40%,#4361ee 70%,#7209b7 100%);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent;
}}
.hero-text p {{ font-size:17px;color:#94a3b8;line-height:1.6;max-width:520px;margin:0; }}
.hero-badge {{
    display:inline-block;padding:5px 14px;border-radius:20px;font-size:11px;font-weight:600;
    text-transform:uppercase;letter-spacing:0.1em;margin-bottom:16px;
    background:rgba(6,214,160,0.12);color:#06d6a0;border:1px solid rgba(6,214,160,0.25);
}}
.hero-3d {{ perspective:800px;flex-shrink:0; }}
.hero-3d svg {{ animation:float3d 6s ease-in-out infinite;filter:drop-shadow(0 20px 60px rgba(6,214,160,0.25)); }}
@keyframes float3d {{
    0%,100% {{ transform:rotateY(-8deg) rotateX(5deg) translateY(0); }}
    50% {{ transform:rotateY(8deg) rotateX(-5deg) translateY(-18px); }}
}}
</style>
</head>
<body>
<div class="hero-section">
    <div class="hero-bg">
        <div class="orb orb-1"></div>
        <div class="orb orb-2"></div>
        <div class="orb orb-3"></div>
        <div class="particle-field">{PARTICLES_HTML}</div>
    </div>
    <div class="hero-content">
        <div class="hero-text">
            <div class="hero-badge">✦ Intelligent Data Pipeline</div>
            <h1>Data Hygiene<br/>Studio</h1>
            <p>Profile, clean, validate and audit any tabular dataset with ML-powered imputation.
            Upload your data, configure rules, and download production-ready clean files.</p>
        </div>
        <div class="hero-3d">
            {HERO_SVG}
        </div>
    </div>
</div>
</body>
</html>
"""
components.html(_hero_html, height=340, scrolling=False)

# ── Pipeline stage visualization ─────────────────────────────────────────────
st.markdown(
    f'<div class="glass-card" style="padding:18px 24px;">'
    f'<div style="font-size:12px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:10px;">Pipeline Stages</div>'
    f'{stages_html()}'
    f'</div>',
    unsafe_allow_html=True,
)


# ══════════════════════════════════════════════════════════════════════════════
#  SIDEBAR
# ══════════════════════════════════════════════════════════════════════════════
@st.cache_data(show_spinner=False)
def sample_frame(rows):
    return generate(rows)


with st.sidebar:
    st.markdown("### 📁 Data Source")
    source = st.radio("Source", ["Upload file", "Sample messy dataset"], label_visibility="collapsed")
    raw, name = None, "dataset"
    if source == "Upload file":
        up = st.file_uploader(
            "CSV, TSV, Excel, JSON or Parquet",
            type=["csv", "tsv", "txt", "xlsx", "xls", "json", "parquet"],
        )
        if up is not None:
            ext = Path(up.name).suffix.lower()
            sheet = None
            if ext in (".xlsx", ".xls"):
                try:
                    sheets = excel_sheets(up, up.name)
                    if len(sheets) > 1:
                        sheet = st.selectbox("📑 Choose sheet", sheets)
                    elif len(sheets) == 1:
                        sheet = sheets[0]
                except Exception as e:
                    st.error(f"Error reading Excel sheets: {e}")
                    st.stop()
            try:
                raw = load(up, up.name, sheet=sheet)
                name = f"{Path(up.name).stem}_{sheet}" if sheet else Path(up.name).stem
            except Exception as e:
                st.error(f"Error loading file: {e}")
                st.stop()
    else:
        rows = st.slider("Rows", 500, 20000, 3000, 500)
        raw, name = sample_frame(rows), "customers_messy"

    st.markdown("---")
    st.markdown("### ⚙️ Configuration")
    mode = st.radio(
        "Rules",
        ["Auto-detect", "Custom YAML"] if source == "Upload file" else ["Sample rules", "Custom YAML"],
        label_visibility="collapsed",
    )
    use_impute = st.checkbox("🧠 Learned imputation (auto-select best)", value=True)
    impute_categorical = st.checkbox("📊 Impute missing categoricals (mode)", value=False)
    max_seconds = st.slider("⏱️ Imputation time limit (s)", 20, 300, 120, 10)

    st.markdown("---")
    st.markdown(
        '<div style="text-align:center;color:var(--text-muted);font-size:11px;padding:8px 0;">'
        "Built by <strong>Tushar</strong> • Data Hygiene Pipeline v2.0</div>",
        unsafe_allow_html=True,
    )

# ══════════════════════════════════════════════════════════════════════════════
#  DATA PREVIEW
# ══════════════════════════════════════════════════════════════════════════════
if raw is None:
    st.markdown(
        '<div class="glass-card" style="text-align:center;padding:60px 40px;">'
        '<div style="font-size:48px;margin-bottom:16px;">📤</div>'
        '<div style="font-size:22px;font-weight:700;color:var(--text-primary);margin-bottom:8px;">Upload a file or choose the sample dataset</div>'
        '<div style="color:var(--text-muted);font-size:14px;">Supports CSV, TSV, Excel (multi-sheet), JSON, and Parquet</div>'
        '</div>',
        unsafe_allow_html=True,
    )
    st.stop()

st.markdown(
    '<div class="section-header"><div class="section-icon">📋</div><h3>Raw Data Preview</h3></div>',
    unsafe_allow_html=True,
)
st.dataframe(raw.head(100), use_container_width=True)

# ══════════════════════════════════════════════════════════════════════════════
#  RULES CONFIGURATION
# ══════════════════════════════════════════════════════════════════════════════
if mode != "Custom YAML":
    base_cfg = (
        infer_config(raw, use_impute, impute_categorical=impute_categorical)
        if mode == "Auto-detect"
        else load_config(DEFAULT_RULES_PATH)
    )
    cfg = copy.deepcopy(base_cfg)
    if use_impute and "imputation" in cfg:
        cfg["imputation"]["max_seconds"] = max_seconds

    st.markdown(
        '<div class="section-header"><div class="section-icon">🛠️</div><h3>Rules Configuration</h3></div>',
        unsafe_allow_html=True,
    )

    rules_df = pd.DataFrame(
        [
            {
                "column": col,
                "detected type": spec.get("type", "string"),
                "missing strategy": spec.get("missing", "keep"),
                "required": bool(spec.get("required", False)),
                "min": "" if spec.get("min") is None else str(spec.get("min")),
                "max": "" if spec.get("max") is None else str(spec.get("max")),
            }
            for col, spec in cfg.get("columns", {}).items()
        ]
    )
    column_config = {
        "column": st.column_config.TextColumn("Column", disabled=True),
        "detected type": st.column_config.SelectboxColumn(
            "Type", options=["string", "category", "int", "float", "date", "bool"], required=True
        ),
        "missing strategy": st.column_config.SelectboxColumn(
            "Missing", options=["keep", "auto", "drop", "mean", "median", "mode", "constant"], required=True
        ),
        "required": st.column_config.CheckboxColumn("Required"),
        "min": st.column_config.TextColumn("Min"),
        "max": st.column_config.TextColumn("Max"),
    }
    edited_df = st.data_editor(
        rules_df, column_config=column_config, hide_index=True, use_container_width=True, key=f"rules_editor_{name}"
    )

    for _, r in edited_df.iterrows():
        c = str(r["column"])
        if c in cfg.get("columns", {}):
            cfg["columns"][c]["type"] = str(r["detected type"])
            m_strat = str(r["missing strategy"])
            if m_strat == "keep":
                cfg["columns"][c].pop("missing", None)
            else:
                cfg["columns"][c]["missing"] = m_strat
            cfg["columns"][c]["required"] = bool(r["required"])
            min_v = str(r["min"]).strip() if pd.notna(r["min"]) else ""
            if min_v == "":
                cfg["columns"][c].pop("min", None)
            else:
                try:
                    cfg["columns"][c]["min"] = float(min_v) if "." in min_v else int(min_v)
                except ValueError:
                    cfg["columns"][c]["min"] = min_v
            max_v = str(r["max"]).strip() if pd.notna(r["max"]) else ""
            if max_v == "":
                cfg["columns"][c].pop("max", None)
            else:
                try:
                    cfg["columns"][c]["max"] = float(max_v) if "." in max_v else int(max_v)
                except ValueError:
                    cfg["columns"][c]["max"] = max_v

    if any(s.get("missing") == "auto" for s in cfg.get("columns", {}).values()):
        cfg.setdefault("imputation", {"mode": "auto"})["max_seconds"] = max_seconds

    untouched = explain_untouched(raw, cfg)
    if untouched:
        with st.expander("🔒 Columns untouched by imputation"):
            for col, msg in untouched.items():
                st.caption(f"• **{col}**: {msg}")

    with st.expander("📄 Rules YAML"):
        st.code(yaml.safe_dump(cfg, sort_keys=False), language="yaml")
else:
    seed_cfg = (
        infer_config(raw, use_impute, impute_categorical=impute_categorical)
        if source == "Upload file"
        else load_config(DEFAULT_RULES_PATH)
    )
    text = st.text_area("rules.yaml", yaml.safe_dump(seed_cfg, sort_keys=False), height=420, key=f"yaml_{name}")
    try:
        cfg = yaml.safe_load(text) or {}
    except yaml.YAMLError as e:
        st.error(f"Invalid YAML: {e}")
        st.stop()

# ══════════════════════════════════════════════════════════════════════════════
#  RUN PIPELINE
# ══════════════════════════════════════════════════════════════════════════════
col_left, col_right = st.columns([1, 3])
with col_left:
    run_clicked = st.button("🚀 Run Pipeline", type="primary", use_container_width=True)

if run_clicked:
    try:
        with st.status("⚡ Running pipeline...", expanded=True) as status:

            def on_progress(msg):
                status.write(msg)

            st.session_state["result"] = run(raw, cfg, progress_fn=on_progress)
            st.session_state["name"] = name
            status.update(label="✅ Pipeline finished!", state="complete", expanded=False)
    except Exception as e:
        st.error(f"Pipeline failed: {e}")
        st.stop()

# ══════════════════════════════════════════════════════════════════════════════
#  RESULTS
# ══════════════════════════════════════════════════════════════════════════════
res = st.session_state.get("result")
if res is None:
    st.stop()

s = res.summary

# ── Metric cards ─────────────────────────────────────────────────────────────
score_delta = (s["score_after"] - s["score_before"]) * 100
rows_worked = s.get("rows_worked_on", 0)
total_actions = s.get("total_actions", s["changes_logged"])
st.markdown(
    metric_cards_html(
        [
            ("🎯", "Quality Score", f"{s['score_after'] * 100:.1f}%", f"+{score_delta:.1f} pts" if score_delta >= 0 else f"{score_delta:.1f} pts"),
            ("📥", "Rows In", f"{s['rows_in']:,}", None),
            ("✅", "Clean Rows", f"{s['rows_clean']:,}", None),
            ("🛠️", "Rows Worked On", f"{rows_worked:,}", f"{rows_worked / max(1, s['rows_in']) * 100:.1f}%"),
            ("🚫", "Quarantined", f"{s['rows_rejected']:,}", None),
            ("⚡", "Total Actions", f"{total_actions:,}", None),
        ]
    ),
    unsafe_allow_html=True,
)

# ── Tabs ─────────────────────────────────────────────────────────────────────
tabs = st.tabs([
    "📊 Quality",
    "🎯 Row Work Showcase",
    "✨ Clean Data",
    "📜 Audit Log",
    "🚫 Quarantined",
    "🔍 Profile",
    "🧠 Imputation",
    "⬇️ Download",
])

with tabs[0]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">📊</div><h3>Quality Dimensions</h3></div>',
        unsafe_allow_html=True,
    )
    dims = pd.DataFrame(
        {
            "Before (%)": {k: round(v * 100, 1) for k, v in res.before.items()},
            "After (%)": {k: round(v * 100, 1) for k, v in res.after.items()},
        }
    )
    dims["Δ Change"] = (dims["After (%)"] - dims["Before (%)"]).round(1)

    left, right = st.columns([1, 1])
    with left:
        st.dataframe(dims, use_container_width=True)
    with right:
        try:
            import plotly.graph_objects as go

            categories = list(dims.index)
            fig = go.Figure()
            fig.add_trace(
                go.Scatterpolar(
                    r=list(dims["Before (%)"]),
                    theta=categories,
                    fill="toself",
                    name="Before",
                    line=dict(color="#f72585", width=2),
                    fillcolor="rgba(247,37,133,0.15)",
                )
            )
            fig.add_trace(
                go.Scatterpolar(
                    r=list(dims["After (%)"]),
                    theta=categories,
                    fill="toself",
                    name="After",
                    line=dict(color="#06d6a0", width=2),
                    fillcolor="rgba(6,214,160,0.15)",
                )
            )
            fig.update_layout(
                polar=dict(
                    bgcolor="rgba(0,0,0,0)",
                    radialaxis=dict(visible=True, range=[0, 100], gridcolor="rgba(255,255,255,0.08)"),
                    angularaxis=dict(gridcolor="rgba(255,255,255,0.08)"),
                ),
                paper_bgcolor="rgba(0,0,0,0)",
                plot_bgcolor="rgba(0,0,0,0)",
                font=dict(color="#94a3b8", family="Inter"),
                legend=dict(orientation="h", yanchor="bottom", y=-0.15, xanchor="center", x=0.5),
                margin=dict(l=60, r=60, t=30, b=40),
                height=380,
            )
            st.plotly_chart(fig, use_container_width=True)
        except ImportError:
            st.bar_chart(dims[["Before (%)", "After (%)"]])

with tabs[1]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">🎯</div><h3>Row-Level Work Showcase & Highlights</h3></div>',
        unsafe_allow_html=True,
    )
    st.caption("Inspect every single transformation performed on your data. Every row modified, value added, duplicate removed, or outlier handled is showcased with its operational rationale.")

    work_log = res.work_log if res.work_log is not None else pd.DataFrame()
    row_sum = res.row_summary if res.row_summary is not None else pd.DataFrame()

    if len(work_log) == 0:
        st.success("✨ No modifications needed — all rows were already in clean, valid form!")
    else:
        # Action breakdown cards
        act_counts = work_log["action"].value_counts()
        imputed_cnt = sum(cnt for act, cnt in act_counts.items() if "impute" in act.lower() or "value added" in act.lower())
        outlier_cnt = sum(cnt for act, cnt in act_counts.items() if "outlier" in act.lower())
        dup_cnt = sum(cnt for act, cnt in act_counts.items() if "duplicate" in act.lower())
        format_cnt = sum(cnt for act, cnt in act_counts.items() if any(k in act.lower() for k in ["trim", "case", "phone", "category", "currency", "footnote"]))

        m_cols = st.columns(4)
        m_cols[0].metric("➕ Values Added / Imputed", f"{imputed_cnt:,}")
        m_cols[1].metric("👥 Duplicates Removed", f"{dup_cnt:,}")
        m_cols[2].metric("⚠️ Outliers Handled", f"{outlier_cnt:,}")
        m_cols[3].metric("🔤 Formats Standardized", f"{format_cnt:,}")

        st.markdown("---")
        st.markdown("#### 🔍 Filter & Explore Work Done")

        f_col1, f_col2, f_col3 = st.columns([2, 2, 2])
        with f_col1:
            all_actions = ["All Actions"] + sorted(work_log["action"].unique().tolist())
            selected_action = st.selectbox("Filter by Action Type", all_actions, key="filter_action")
        with f_col2:
            all_cols = ["All Columns"] + sorted([c for c in work_log["column"].unique().tolist() if c != "*"])
            selected_col = st.selectbox("Filter by Column", all_cols, key="filter_col")
        with f_col3:
            search_query = st.text_input("Search Reasons or Values", placeholder="e.g. median, duplicate, E.164, outlier...", key="search_reason")

        filtered_log = work_log.copy()
        if selected_action != "All Actions":
            filtered_log = filtered_log[filtered_log["action"] == selected_action]
        if selected_col != "All Columns":
            filtered_log = filtered_log[filtered_log["column"] == selected_col]
        if search_query.strip():
            q = search_query.strip().lower()
            filtered_log = filtered_log[
                filtered_log["reason"].astype(str).str.lower().str.contains(q, na=False)
                | filtered_log["before_value"].astype(str).str.lower().str.contains(q, na=False)
                | filtered_log["after_value"].astype(str).str.lower().str.contains(q, na=False)
            ]

        st.markdown(f"**Showing {len(filtered_log):,} work actions across {filtered_log['row_id'].nunique():,} unique rows:**")
        st.dataframe(
            filtered_log[["row_id", "stage", "function_name", "action", "column", "before_value", "after_value", "reason"]],
            use_container_width=True,
            hide_index=True,
        )

        st.markdown("---")
        st.markdown("#### 🔬 Single Row Deep-Dive Inspector")
        all_row_ids = sorted(work_log["row_id"].unique().tolist())
        selected_row_id = st.selectbox(
            "Select Row ID to inspect all work done and exact reasons:",
            all_row_ids,
            format_func=lambda rid: f"Row #{rid} ({len(work_log[work_log['row_id'] == rid])} actions)",
            key="deep_dive_row_select",
        )

        if selected_row_id:
            row_actions = work_log[work_log["row_id"] == selected_row_id]
            st.markdown(
                f'<div style="background:var(--bg-glass);border:1px solid var(--border-glass);border-radius:12px;padding:16px 20px;margin-bottom:16px;">'
                f'<span style="font-size:18px;font-weight:700;color:var(--text-primary);">Row #{selected_row_id}</span> &nbsp; '
                f'<span class="stage-badge" style="color:#06d6a0;border-color:rgba(6,214,160,0.3);">{len(row_actions)} Actions Logged</span>'
                f'</div>',
                unsafe_allow_html=True,
            )

            # Compare raw row vs clean row if available
            raw_row = res.raw.iloc[selected_row_id - 1 : selected_row_id] if res.raw is not None and (selected_row_id - 1) < len(res.raw) else None
            clean_match = None
            if res.clean_row_ids is not None and selected_row_id in res.clean_row_ids:
                clean_idx = res.clean_row_ids.index(selected_row_id)
                clean_match = res.clean.iloc[clean_idx : clean_idx + 1]

            comp_col1, comp_col2 = st.columns(2)
            with comp_col1:
                st.markdown("**📥 Original Input Row**")
                if raw_row is not None:
                    st.dataframe(raw_row, use_container_width=True)
                else:
                    st.caption("Raw data not available")
            with comp_col2:
                st.markdown("**✨ Clean Output Row**")
                if clean_match is not None:
                    st.dataframe(clean_match, use_container_width=True)
                else:
                    st.warning("This row was quarantined or removed as a duplicate/outlier during processing.")

            st.markdown("**Detailed Action Timeline & Operational Reasons:**")
            for step_num, (_, act_row) in enumerate(row_actions.iterrows(), 1):
                st.markdown(
                    f'<div style="background:rgba(255,255,255,0.02);border-left:4px solid #06d6a0;border-radius:0 8px 8px 0;padding:12px 18px;margin-bottom:12px;border:1px solid var(--border-glass);border-left:4px solid #06d6a0;">'
                    f'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">'
                    f'<span style="font-weight:700;color:#06d6a0;">Step {step_num}: {act_row["action"]}</span>'
                    f'<span style="font-size:11px;color:var(--text-muted);font-family:monospace;">{act_row["function_name"]}</span>'
                    f'</div>'
                    f'<div style="font-size:13px;color:var(--text-secondary);margin-bottom:4px;">'
                    f'<strong>Column:</strong> <code>{act_row["column"]}</code> &nbsp;|&nbsp; '
                    f'<strong>Before:</strong> <code>{act_row["before_value"]}</code> &nbsp;➔&nbsp; '
                    f'<strong>After:</strong> <code>{act_row["after_value"]}</code>'
                    f'</div>'
                    f'<div style="font-size:13px;color:var(--text-primary);margin-top:6px;background:rgba(6,214,160,0.06);padding:8px 12px;border-radius:6px;">'
                    f'💡 <strong>Reason:</strong> {act_row["reason"]}'
                    f'</div>'
                    f'</div>',
                    unsafe_allow_html=True,
                )

with tabs[2]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">✨</div><h3>Clean Data</h3></div>',
        unsafe_allow_html=True,
    )
    st.caption("Production-ready clean dataset with optional row & cell modification highlights.")

    clean_df = res.clean.copy()
    surviving_ids = res.clean_row_ids or []
    if surviving_ids and len(surviving_ids) == len(clean_df):
        clean_df.insert(0, "row_id", surviving_ids)

    highlight_toggle = st.checkbox("🎨 Highlight cells & rows that were worked on", value=True)

    if highlight_toggle and res.work_log is not None and len(res.work_log):
        st.markdown(
            '<div style="display:flex;gap:16px;font-size:12px;margin-bottom:12px;">'
            '<span><span style="display:inline-block;width:12px;height:12px;background:rgba(6,214,160,0.35);border-radius:2px;margin-right:4px;"></span> Imputed / Added Value</span>'
            '<span><span style="display:inline-block;width:12px;height:12px;background:rgba(251,133,0,0.35);border-radius:2px;margin-right:4px;"></span> Outlier Capped</span>'
            '<span><span style="display:inline-block;width:12px;height:12px;background:rgba(67,97,238,0.35);border-radius:2px;margin-right:4px;"></span> Formatted / Standardized</span>'
            '</div>',
            unsafe_allow_html=True,
        )

        # Build style map
        cell_work_map = {}
        for _, r in res.work_log.iterrows():
            key = (int(r["row_id"]), str(r["column"]))
            cell_work_map[key] = r["action"]

        def style_clean_frame(df):
            styles = pd.DataFrame("", index=df.index, columns=df.columns)
            for i, idx in enumerate(df.index):
                rid = df.loc[idx, "row_id"] if "row_id" in df.columns else (surviving_ids[i] if i < len(surviving_ids) else None)
                if rid is None:
                    continue
                for c in df.columns:
                    if c == "row_id":
                        continue
                    act = cell_work_map.get((rid, c))
                    if act:
                        if "impute" in act.lower() or "value added" in act.lower():
                            styles.loc[idx, c] = "background-color: rgba(6, 214, 160, 0.28); color: #ffffff; font-weight: 600;"
                        elif "outlier" in act.lower():
                            styles.loc[idx, c] = "background-color: rgba(251, 133, 0, 0.28); color: #ffffff; font-weight: 600;"
                        else:
                            styles.loc[idx, c] = "background-color: rgba(67, 97, 238, 0.28); color: #ffffff;"
            return styles

        st.dataframe(clean_df.head(1000).style.apply(style_clean_frame, axis=None), use_container_width=True)
    else:
        st.dataframe(clean_df.head(1000), use_container_width=True)

with tabs[3]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">📜</div><h3>Audit Log</h3></div>',
        unsafe_allow_html=True,
    )
    if len(res.audit):
        summary_df = (
            res.audit.groupby(["step", "rule", "column"], as_index=False)["rows_affected"]
            .sum()
            .sort_values("rows_affected", ascending=False)
        )
        st.dataframe(summary_df, use_container_width=True)
        with st.expander("📋 Full audit log"):
            st.dataframe(res.audit, use_container_width=True)
    else:
        st.success("✨ Nothing needed fixing — your data was already clean!")

with tabs[4]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">🚫</div><h3>Quarantined Rows</h3></div>',
        unsafe_allow_html=True,
    )
    if len(res.rejected):
        reason_counts = res.rejected["reject_reason"].astype(str).str.split("; ").explode().value_counts()
        try:
            import plotly.express as px

            fig = px.bar(
                x=reason_counts.values,
                y=reason_counts.index,
                orientation="h",
                color=reason_counts.values,
                color_continuous_scale=["#4361ee", "#06d6a0"],
            )
            fig.update_layout(
                paper_bgcolor="rgba(0,0,0,0)",
                plot_bgcolor="rgba(0,0,0,0)",
                font=dict(color="#94a3b8", family="Inter"),
                xaxis=dict(title="Count", gridcolor="rgba(255,255,255,0.06)"),
                yaxis=dict(title=""),
                coloraxis_showscale=False,
                margin=dict(l=10, r=10, t=10, b=10),
                height=max(200, len(reason_counts) * 35 + 60),
            )
            st.plotly_chart(fig, use_container_width=True)
        except ImportError:
            st.bar_chart(reason_counts)
        st.dataframe(res.rejected, use_container_width=True)
    else:
        st.success("🎉 No rows quarantined — all rows passed validation!")

with tabs[5]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">🔍</div><h3>Data Profiles</h3></div>',
        unsafe_allow_html=True,
    )
    a, b = st.columns(2)
    a.markdown("**🔴 Before Cleaning**")
    a.dataframe(res.profile_before.astype(str), use_container_width=True)
    b.markdown("**🟢 After Cleaning**")
    b.dataframe(res.profile_after.astype(str), use_container_width=True)

with tabs[6]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">🧠</div><h3>Imputation Results</h3></div>',
        unsafe_allow_html=True,
    )
    im = s.get("imputation")
    if not im:
        st.info("No learned imputation ran. Enable it in the sidebar and use data with missing numeric values.")
    elif "scores" not in im:
        st.warning(f"No learned method used: {im.get('reason', '')}")
    else:
        st.markdown(
            f'<div class="winner-badge">🏆 Winner: {im["method"].upper()} &nbsp;•&nbsp; '
            f'{im["hidden_cells"]} cells validated &nbsp;•&nbsp; '
            f'{im["fit_rows"]} rows fitted &nbsp;•&nbsp; '
            f'{im["seconds"]}s</div>',
            unsafe_allow_html=True,
        )

        a, b = st.columns(2)
        with a:
            st.markdown("**Held-out RMSE per method** (lower = better)")
            try:
                import plotly.graph_objects as go

                methods = list(im["scores"].keys())
                values = list(im["scores"].values())
                colors = ["#06d6a0" if m == im["method"] else "#4361ee" for m in methods]
                fig = go.Figure(
                    go.Bar(
                        x=methods,
                        y=values,
                        marker=dict(
                            color=colors,
                            line=dict(width=0),
                            cornerradius=6,
                        ),
                        text=[f"{v:.4f}" for v in values],
                        textposition="outside",
                        textfont=dict(color="#94a3b8", size=12),
                    )
                )
                fig.update_layout(
                    paper_bgcolor="rgba(0,0,0,0)",
                    plot_bgcolor="rgba(0,0,0,0)",
                    font=dict(color="#94a3b8", family="Inter"),
                    xaxis=dict(gridcolor="rgba(255,255,255,0.06)"),
                    yaxis=dict(title="RMSE", gridcolor="rgba(255,255,255,0.06)"),
                    margin=dict(l=10, r=10, t=30, b=10),
                    height=350,
                )
                st.plotly_chart(fig, use_container_width=True)
            except ImportError:
                st.bar_chart(pd.Series(im["scores"], name="RMSE"))

        with b:
            st.markdown("**Cells filled per column**")
            st.dataframe(pd.DataFrame(im["columns"]).T.round(4), use_container_width=True)

        if im.get("dae_note"):
            st.warning(f"⚡ {im['dae_note']}")
        for k, v in im.get("skipped", {}).items():
            st.caption(f"⏭️ {k} not used: {v}")
        st.caption(
            "ℹ️ Error is measured on a 10% random sample of known values, on standardized data (1.0 ≈ guessing the mean). "
            "This estimates error under random missingness—not a guarantee. Every filled cell is flagged with a `_was_imputed` column."
        )

    untouched = explain_untouched(raw, cfg)
    if untouched:
        st.markdown("**🔒 Columns left untouched**")
        for col, msg in untouched.items():
            st.caption(f"• **{col}**: {msg}")

with tabs[7]:
    st.markdown(
        '<div class="section-header"><div class="section-icon">⬇️</div><h3>Download Results</h3></div>',
        unsafe_allow_html=True,
    )
    stem = st.session_state["name"]

    st.markdown(
        '<div class="download-grid">'
        '<div class="download-card"><div class="dl-icon">📊</div><div class="dl-title">Excel Workbook</div><div class="dl-desc">Multi-sheet styled .xlsx report</div></div>'
        '<div class="download-card"><div class="dl-icon">🗄️</div><div class="dl-title">SQLite Database</div><div class="dl-desc">Relational .db with clean & work tables</div></div>'
        '<div class="download-card"><div class="dl-icon">📄</div><div class="dl-title">Clean CSV</div><div class="dl-desc">Production-ready cleaned data</div></div>'
        '<div class="download-card"><div class="dl-icon">🎯</div><div class="dl-title">Row Work Log</div><div class="dl-desc">Every change & reason documented</div></div>'
        '<div class="download-card"><div class="dl-icon">🚫</div><div class="dl-title">Quarantined</div><div class="dl-desc">Rejected rows with reasons</div></div>'
        '<div class="download-card"><div class="dl-icon">📈</div><div class="dl-title">HTML Report</div><div class="dl-desc">Interactive quality report</div></div>'
        '</div>',
        unsafe_allow_html=True,
    )

    import tempfile
    from hygiene.export import to_excel_workbook, to_sqlite_database

    excel_bytes = to_excel_workbook(res)

    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp_db:
        to_sqlite_database(res, tmp_db.name)
        sqlite_bytes = Path(tmp_db.name).read_bytes()

    d1, d2, d3 = st.columns(3)
    with d1:
        st.download_button("📊 Complete Excel (.xlsx)", excel_bytes, f"{stem}_full_report.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", use_container_width=True)
        st.download_button("📄 Clean CSV", res.clean.to_csv(index=False).encode(), f"{stem}_clean.csv", "text/csv", use_container_width=True)
    with d2:
        st.download_button("🗄️ SQLite Database (.db)", sqlite_bytes, f"{stem}_database.db", "application/x-sqlite3", use_container_width=True)
        if res.work_log is not None:
            st.download_button("🎯 Row Work Log CSV", res.work_log.to_csv(index=False).encode(), f"{stem}_work_log.csv", "text/csv", use_container_width=True)
    with d3:
        st.download_button("📈 HTML Quality Report", build_html(res, stem).encode(), f"{stem}_report.html", "text/html", use_container_width=True)
        st.download_button("🚫 Quarantined CSV", res.rejected.to_csv(index=False).encode(), f"{stem}_rejected.csv", "text/csv", use_container_width=True)
        if res.row_summary is not None:
            st.download_button("📋 Row Summary CSV", res.row_summary.to_csv(index=False).encode(), f"{stem}_row_summary.csv", "text/csv", use_container_width=True)
