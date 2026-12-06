---
name: Field Clinical Sunlit
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#45464d'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#76777d'
  outline-variant: '#c6c6cd'
  surface-tint: '#565e74'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#131b2e'
  on-primary-container: '#7c839b'
  inverse-primary: '#bec6e0'
  secondary: '#006a61'
  on-secondary: '#ffffff'
  secondary-container: '#86f2e4'
  on-secondary-container: '#006f66'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#00174b'
  on-tertiary-container: '#497cff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dae2fd'
  primary-fixed-dim: '#bec6e0'
  on-primary-fixed: '#131b2e'
  on-primary-fixed-variant: '#3f465c'
  secondary-fixed: '#89f5e7'
  secondary-fixed-dim: '#6bd8cb'
  on-secondary-fixed: '#00201d'
  on-secondary-fixed-variant: '#005049'
  tertiary-fixed: '#dbe1ff'
  tertiary-fixed-dim: '#b4c5ff'
  on-tertiary-fixed: '#00174b'
  on-tertiary-fixed-variant: '#003ea8'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  headline-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 34px
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md-mobile:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '700'
    lineHeight: 28px
  headline-sm:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '500'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-lg:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 18px
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
  telemetry-md:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  telemetry-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.25rem
---

## Brand & Style

This design system is engineered specifically for rural frontline Accredited Social Health Activists (ASHA) and Auxiliary Nurse Midwives (ANM) operating under intense, direct sunlit conditions across varying terrains in India. The operational context demands extreme visual clarity, absolute functional legibility, and high-trust ergonomics. Users frequently navigate the interface with one hand while holding a child, vaccine carrier, or paper register, often facing physical screen glare, thermal throttling, low-cost low-nits displays, and intermittent connectivity.

The aesthetic philosophy balances **Clinical Utilitarianism** and **Tactile Affirmation**:
- **Glare-Defiant Contrast:** Avoid subtle low-contrast gray-on-gray tints. Every clinical signal, text block, and prompt utilizes authoritative contrast ratios that cut through high ambient outdoor lux levels.
- **Multilingual Clarity:** Equal graphic weight for Devanagari script, regional Indian languages, and Hinglish transliterations alongside standard Latin characters, preventing clipping or reduced x-height readability.
- **High-Affordance Directness:** Eliminates decorative micro-interactions and hidden gestures. Buttons and inputs feature clear physical affordance, obvious tap targets, and immediate voice-first visual feedback (transcription waves, barge-in correction chips, and auditory state anchors).

## Colors

The palette is tuned specifically for sun-drenched mobile screens and fast outdoor triaging. Low-contrast pastels and delicate gradients are banned; instead, the system utilizes deeply saturated anchors paired with crisp, high-luminance functional tints.

### Palette Architecture
- **Primary Navy (`#0F172A`):** The operational core. Provides uncompromising legibility for primary headers, high-criticality data labels, primary text, and base state structures. Contrast against the `#F8FAFC` canvas exceeds 15:1.
- **Health Teal (`#0D9488`):** The clinical brand identity. Represents clinical protocol compliance, active patient workflow navigation, and primary clinical actions. Paired with `#F0FDFA` for contextual field groupings.
- **Voice Active Blue (`#2563EB`):** Dedicated exclusively to voice agent interaction, microphone input pulses, active speech streaming, and live transcription buffers. Backed by `#EFF6FF` for continuous listening strips.
- **Confirmed / Due Emerald (`#059669`):** Indicates verified immunization records, commit actions, validated maternal health milestones, and timely vaccine schedules. Tint background: `#ECFDF5`.
- **Clarify / Overdue Amber (`#D97706`):** Triggers disambiguation protocols, conversational barge-in correction options, scheduled drop-outs, and pending follow-up alerts. Tint background: `#FFFBEB`.
- **Warning / Zero-Dose Crimson (`#DC2626`):** Dedicated to urgent medical triage flags, missed zero-dose immunization alerts, high-risk maternal vitals, and emergency referral routing. Tint background: `#FEF2F2`.
- **Canvas & Surface:** `#F8FAFC` (Slate-50) canvas prevents blinding white reflection under direct sun, while `#FFFFFF` card surfaces with explicit `#E2E8F0` structural outlines provide clear physical separation.

## Typography

The typographic hierarchy prioritizes universal legibility across diverse literacy proficiencies and varied script rendering systems (Latin, Devanagari, Gurmukhi, Bengali, and southern Dravidian scripts). 

### Principles
- **Inter as Core Engine:** Built with a tall x-height, open apertures, and wide counters to avoid glyph confusion in low-resolution screens or harsh sunlight. Body text starts at an elevated base size (`16px` for `body-md`, `18px` for `body-lg`) to facilitate effortless scanning at arm's length.
- **JetBrains Mono for Telemetry:** Used strictly for tabular, real-time computational data: offline synchronization queues, voice-to-text inference latency (e.g., `0.8s latency`), GPS coordinates, and patient Aadhaar/ABHA last-4 identifiers. Tabular numbers eliminate horizontal layout shifts during live data streaming.
- **Devanagari Baseline Safeguards:** Line-height values provide at least 6–8px of overhead clearance above standard glyphs to guarantee that vowel modifiers (matras like *Urdhva*, *Reph*, *Anusvara*) never intersect borders or adjacent rows.

## Layout & Spacing

Field operations dictate a thumb-first, single-column fluid layout hierarchy. The system prioritizes rapid vertical scanning over horizontal compression.

### Breakpoint Strategy
- **Compact Mobile (320px – 480px):** Single-column stacked cards. 16px screen margins (`margin: 1rem`) ensure maximum horizontal canvas utilization while preventing accidental screen bezel clipping. Sticky bottom ergonomic action zones reserved for voice triggers and primary action commits.
- **Field Tablet / ANM Register Mode (481px – 840px):** 2-column balanced grid with a fixed 16px gutter (`gutter: 1rem`). The left pane holds the ongoing maternal/infant cohort list; the right pane displays the active clinical encounter, telemetry, and verbal transcription stack.
- **Desktop / Block HQ Supervisor Portal (841px+):** Max fixed-width viewport container of 1200px centered, utilizing a 12-column grid for batch sync validation, supply chain vaccine cold-chain tracking, and escalation audits.

### Touch Target Standard
All interactive elements adhere to an expanded outdoor accessibility standard:
- Primary interactive controls feature a mandatory minimum height of `48px`.
- Dedicated thumb actions (e.g., Floating Voice Dictation, Complete Visit CTA) scale between `56px` and `72px` with a minimum surrounding spatial buffer of `space-sm` (8px) to prevent mis-taps during transit or field conditions.

## Elevation & Depth

Under direct sunlight, soft diffuse drop shadows vanish completely, causing interfaces relying on blur depth to flatten into unreadable white blocks. This system replaces ambient shadow gradients with **Structural High-Contrast Borders and Tinted Depth Panels**.

### Elevation Stack
- **Level 0 (Field Canvas):** `#F8FAFC`. Provides a grounded, non-reflective base plane that reduces battery consumption and screen glare.
- **Level 1 (Encounter & Patient Cards):** `#FFFFFF` surface surrounded by a crisp `1px solid #E2E8F0` border. Zero box-shadow. Structural containment guarantees separation even when the screen is viewed at severe 45-degree angles in field sunlight.
- **Level 2 (Active Focus & Clarification Sheets):** `#FFFFFF` surface elevated by a dual-line edge: `1px solid #CBD5E1` combined with an immediate `2px` inset or offset stroke in the semantic color (e.g., `#D97706` for clarification items).
- **Level 3 (Voice Streaming Strip & Critical Overlays):** Pinned floating bottom sheets with high-contrast perimeter definition (`1.5px solid #0F172A`) backed by a minimal, tightly cast structural offset: `box-shadow: 0px 4px 0px 0px rgba(15, 23, 42, 0.12)`. Avoid blurs larger than `4px` to maintain physical edge definition.

## Shapes

The design system enforces a balanced `roundedness: 2` scale, standardizing base container corners at `0.5rem` (8px), card modules at `0.75rem` (12px), and major interaction anchors at `1rem` (16px). Fully circular radii are restricted exclusively to voice action buttons, round state chips, and touch-target radio inputs.

### Geometric Discipline
- **Encounter Cards & Panels:** Fixed `12px` (`rounded-lg`) corner curvature. This prevents the harshness of raw brutalist boxes while preventing excessive curved padding loss on smaller phone screens.
- **Interactive Badges & Status Tags:** `6px` to `8px` corner radius. Crisp, contained, and unmistakably distinct from clickable pill buttons.
- **Action Triggers & Microphones:** Large circular geometry (`border-radius: 9999px`) for the primary voice capture button creates a distinct visual contrast against rectangular patient record cards.

## Components

### 1. Primary & Secondary Field Buttons
- **Voice Mic FAB / Primary Trigger:** Sized at `64px` height minimum. Active state features `#2563EB` fill, white microphone icon, with a high-contrast concentric pulse ring (`#EFF6FF`). Tap-to-talk or hold-to-speak responsive states.
- **Commit / Confirm Button:** Sized at `52px` height. Solid `#059669` fill, white uppercase/bold text, 8px corner radius. High contrast against both canvas and white surfaces.
- **Secondary / Action Ghost:** `50px` height. White `#FFFFFF` surface with `2px solid #0F172A` outline and `#0F172A` bold typography. Never uses washed-out 1px borders.

### 2. Status Chips & Clarification Badges
- **Vaccine Due Chip:** `#ECFDF5` background with `1px solid #059669` and `#065F46` bold text.
- **Disambiguation / Clarify Chip:** `#FFFBEB` background with `1.5px solid #D97706` and `#92400E` text. Designed with a tap target of at least `44px` height to allow ASHA workers to quickly confirm verbal misunderstandings (e.g., *"Pentavalent 1 vs Oral Polio"*).
- **Critical Alert / Zero-Dose Flag:** Solid `#DC2626` background with crisp `#FFFFFF` bold text. Accompanied by a leading icon for non-text comprehension.

### 3. Cards (Patient Cohort & Encounter Records)
- Structured on `#FFFFFF` with `12px` border radius and `1px solid #E2E8F0`.
- Internal sections separated by explicit `1px solid #F1F5F9` dividers, not empty white space alone.
- Headers prioritize patient name (in bilingual English + local script), age in months/years, and ABHA ID with JetBrains Mono tabular styling.

### 4. Form Inputs & Field Steppers
- Input containers feature a minimum height of `52px` with a `2px solid #CBD5E1` border that darkens to `2px solid #0F172A` on focus.
- Floating label sizes stay at minimum `13px` to remain completely legible in outdoor sunlight.
- Numeric counters (e.g., Blood Pressure, Paracetamol dosage, Weight in kg) feature flanking increment/decrement buttons sized `48px × 48px` minimum.

### 5. Checkboxes & Radio Controls
- Minimum dimensions of `24px × 24px` within a hit-box container of `48px × 48px`.
- High-contrast checked state: Solid `#0D9488` fill with a `3px` white inner checkmark.
- Radio buttons feature a visible `3px` solid ring and `12px` solid internal dot on active selection.

### 6. Voice Waveform & Active Listening Strip
- Positioned persistently at the lower screen quadrant without obscuring primary scroll content.
- Uses `#EFF6FF` background with a top border of `2px solid #2563EB`.
- Displays real-time bilingual interim speech recognition results accompanied by an animated 4-bar blue visualizer and a JetBrains Mono latency metric (`0.8s RT`).