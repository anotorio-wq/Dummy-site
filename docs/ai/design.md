# design.md — Proveli Design System (AI Reference)

> Load this file when making UI design decisions, building new components, or implementing any screen.
> This is the AI-optimized summary. The full human-readable Proveli Design System lives in `/design.md` at repo root.
> Light mode only — no dark mode implementation.

---

## DESIGN PHILOSOPHY

The Proveli platform is a suite of internal business tools. The aesthetic is **modern, confident, and gradient-forward** — not sterile enterprise software.

- **Light mode always** — clean, bright, professional
- **Subtle gradients everywhere** — backgrounds, cards, hero sections, login panels
- **Consistent theming** — every app carries its department color, adapts the gradient palette
- **Restrained flourishes** — gradients and shapes add depth, never distraction
- **The Proveli Bar** ties all apps together visually

---

## TYPOGRAPHY

### Fonts (via next/font — never CDN)
```typescript
import { DM_Sans, Playfair_Display, JetBrains_Mono } from 'next/font/google';

const dmSans = DM_Sans({ subsets: ['latin'], weight: ['300','400','500','600','700'] });
const playfair = Playfair_Display({ subsets: ['latin'], weight: ['400','500','600'] });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], weight: ['300','400','500'] });
```

| Role | Font | Use |
|------|------|-----|
| Display / headlines | Playfair Display | Hero text, page titles, auth panel headings |
| UI / body | DM Sans | Everything else — nav, labels, body, forms, tables |
| Monospace | JetBrains Mono | IDs, order numbers, specs, code, measurements |

### Type scale (fluid)
```css
--text-xs:   clamp(0.75rem,  0.7rem  + 0.25vw, 0.875rem);
--text-sm:   clamp(0.875rem, 0.8rem  + 0.35vw, 1rem);
--text-base: clamp(1rem,     0.95rem + 0.25vw, 1.125rem);
--text-lg:   clamp(1.125rem, 1rem    + 0.5vw,  1.25rem);
--text-xl:   clamp(1.25rem,  1.1rem  + 0.75vw, 1.5rem);
--text-2xl:  clamp(1.5rem,   1.3rem  + 1vw,    2rem);
--text-3xl:  clamp(1.875rem, 1.5rem  + 1.5vw,  2.5rem);
--text-4xl:  clamp(2.25rem,  1.8rem  + 2vw,    3.5rem);
```

---

## COLOR SYSTEM

### Master brand tokens
```css
--proveli-800: #0F2348;   /* deep navy — dark panel backgrounds */
--proveli-600: #1A3A6E;   /* brand navy — logo, wordmark */
--proveli-500: #1B4FD8;   /* interactive blue — buttons, links, focus */
--proveli-400: #3B6EEA;   /* hover state */
--proveli-300: #6B93F0;   /* light interactive */
--proveli-100: #DBEAFE;   /* light tint */
--proveli-50:  #EFF6FF;   /* subtle background tint */
--silver-500:  #8A9CB5;   /* logo secondary mark */
```

### Department color tokens

Set `data-dept` on the app root. These tokens become `--dept`, `--dept-dark`, `--dept-pale`.

| Department | Primary | Dark | Pale | data-dept value |
|------------|---------|------|------|-----------------|
| Sales / CRM | `#F59E0B` | `#92400E` | `#FFFBEB` | `sales` |
| Operations | `#06B6D4` | `#164E63` | `#ECFEFF` | `ops` |
| People Ops | `#A855F7` | `#6B21A8` | `#FAF5FF` | `people` |
| Finance | `#059669` | `#065F46` | `#ECFDF5` | `finance` |
| Marketing | `#EC4899` | `#9D174D` | `#FDF2F8` | `marketing` |
| IT | `#6366F1` | `#3730A3` | `#EEF2FF` | `it` |
| Customer Service | `#F97316` | `#9A3412` | `#FFF7ED` | `cs` |
| Leadership / Admin | `#64748B` | `#334155` | `#F8FAFC` | `leadership` |
| Shared Tools | `#1B4FD8` | `#1D4ED8` | `#EFF6FF` | `shared` |

### Semantic colors (never use dept colors for status)
```css
--color-success: #22C55E;   bg: #F0FDF4
--color-warning: #EAB308;   bg: #FEFCE8
--color-error:   #EF4444;   bg: #FEF2F2
--color-info:    #3B82F6;   bg: #EFF6FF
```

---

## GRADIENT SYSTEM

Gradients are a first-class design element. Use them to add depth, warmth, and modern feel.

### Base gradient tokens
```css
/* Light background gradients — subtle, used on page backgrounds */
--gradient-page:   linear-gradient(135deg, #ffffff 0%, #f0f4ff 50%, #fafbff 100%);
--gradient-subtle: linear-gradient(180deg, #ffffff 0%, var(--proveli-50) 100%);

/* Card/surface gradients */
--gradient-card:   linear-gradient(135deg, #ffffff 0%, #f8faff 100%);
--gradient-card-hover: linear-gradient(135deg, #f8faff 0%, #f0f4ff 100%);

/* Dept-tinted gradients — generated from dept color */
--gradient-dept:   linear-gradient(135deg, var(--dept-pale) 0%, #ffffff 60%);

/* Mesh gradient for hero/login panels — adapt per dept/brand */
--gradient-mesh: radial-gradient(ellipse at 20% 50%, var(--dept) 0%, transparent 60%),
                 radial-gradient(ellipse at 80% 20%, var(--proveli-600) 0%, transparent 55%),
                 radial-gradient(ellipse at 60% 80%, color-mix(in srgb, var(--dept) 60%, #000) 0%, transparent 50%),
                 linear-gradient(135deg, var(--proveli-800) 0%, var(--proveli-600) 100%);
```

### Where to use gradients

```
Page backgrounds:     --gradient-page or --gradient-subtle — very subtle, 5% shift
Card backgrounds:     --gradient-card — barely perceptible depth on hover
Auth panel (left):    --gradient-mesh — rich, deep, dark gradient with shapes
Section heroes:       dept-tinted gradient — pulls dept color at 8–12% opacity
Stat card accents:    left border or top stripe in dept color with gradient fade
Button (primary):     linear-gradient(135deg, --proveli-500, --proveli-400)
```

### Gradient rules
```
✓ Dark panel gradients: deep navy base with dept color as accent point
✓ Light surface gradients: barely visible — 3–8% shift from white
✓ Always test gradient contrast — text on gradient must pass WCAG AA
✓ Use radial gradients for organic, warm feel
✓ Use linear gradients for clean, directional surfaces
✗ Never full-saturation color gradients on backgrounds — too harsh
✗ Never gradient text unless it's a display headline > 32px
✗ Never animate gradients — use opacity transitions instead
```

---

## LOGIN / AUTH PAGE PATTERN

All Proveli apps use the split-screen login layout. This is the standard — not optional.

### Layout structure
```
┌─────────────────────────┬──────────────────────────┐
│                         │                          │
│   LEFT PANEL — 55%      │   RIGHT PANEL — 45%      │
│   Dark gradient bg      │   White background       │
│   Brand/dept color mesh │   Centered form card     │
│                         │                          │
│   Logo mark + wordmark  │   "Sign In"              │
│                         │   "Enter your credentials│
│   App name + tagline    │    to access the platform│
│                         │                          │
│   3 feature callouts    │   [Username input]       │
│   with icons            │   [Password input]       │
│                         │   [Sign In button]       │
│   Floating shapes       │                          │
│   (rounded rects,       │   Privacy · Terms        │
│    blurred, dept color) │                          │
│                         │                          │
│   © 2026 Proveli, LLC   │                          │
└─────────────────────────┴──────────────────────────┘
```

### Implementation

```typescript
// app/(auth)/sign-in/page.tsx
export default function SignInPage() {
  return (
    <div className="flex min-h-screen">
      {/* LEFT — gradient panel */}
      <div className="relative hidden lg:flex lg:w-[55%] flex-col justify-between p-12 overflow-hidden"
           style={{ background: 'var(--gradient-mesh)' }}>

        {/* Floating decorative shapes — adapt color per app dept */}
        <AuthShapes />

        {/* Logo */}
        <div className="relative z-10">
          <ProveliMark className="w-10 h-10" />
          <span className="text-white/90 font-semibold tracking-wide ml-3">PROVELI</span>
        </div>

        {/* Hero content */}
        <div className="relative z-10 space-y-8">
          <div>
            <h1 className="text-4xl font-playfair text-white font-medium leading-tight">
              {APP_TITLE}
            </h1>
            <p className="text-white/70 text-base mt-3 max-w-sm leading-relaxed">
              {APP_DESCRIPTION}
            </p>
          </div>

          {/* Feature list */}
          <div className="space-y-4">
            {FEATURES.map((f) => (
              <div key={f.label} className="flex items-start gap-4">
                <div className="p-2 rounded-lg bg-white/10 backdrop-blur-sm">
                  <f.icon className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-white font-medium text-sm">{f.label}</p>
                  <p className="text-white/60 text-xs mt-0.5">{f.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <p className="relative z-10 text-white/40 text-xs">
          © {new Date().getFullYear()} Proveli, LLC. All rights reserved.
        </p>
      </div>

      {/* RIGHT — form panel */}
      <div className="flex flex-1 items-center justify-center bg-gray-50/50 p-8">
        <div className="w-full max-w-sm">
          {/* Mobile logo — shown only when left panel is hidden */}
          <div className="lg:hidden mb-8 flex items-center gap-3">
            <ProveliMark className="w-8 h-8" />
            <span className="font-semibold text-proveli-600">PROVELI</span>
          </div>

          <div className="bg-white rounded-2xl shadow-lg p-8 border border-gray-100">
            <h2 className="text-xl font-semibold text-gray-900">Sign In</h2>
            <p className="text-sm text-gray-500 mt-1">
              Enter your credentials to access the platform
            </p>
            <SignInForm className="mt-6" />
          </div>

          <div className="mt-6 text-center text-xs text-gray-400 space-x-3">
            <a href="/privacy" className="hover:text-gray-600">Privacy Policy</a>
            <span>·</span>
            <a href="/terms" className="hover:text-gray-600">Terms & Conditions</a>
          </div>
        </div>
      </div>
    </div>
  );
}
```

### Decorative shapes component

```typescript
// components/auth/auth-shapes.tsx
// Floating rounded rectangles — color adapts to dept/brand
// Sizes, rotations, and positions vary per app for uniqueness

export function AuthShapes() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {/* Large shape — top right */}
      <div className="absolute -top-16 -right-16 w-72 h-72 rounded-[3rem]
                      border border-white/10 bg-white/5 backdrop-blur-sm
                      rotate-12" />
      {/* Medium shape — middle right */}
      <div className="absolute top-1/3 right-8 w-32 h-32 rounded-2xl
                      border border-white/8 bg-white/4
                      rotate-45" />
      {/* Small shape — bottom left area */}
      <div className="absolute bottom-32 left-16 w-20 h-20 rounded-xl
                      border border-white/10 bg-white/6
                      -rotate-12" />
      {/* Accent shape — dept color glow */}
      <div className="absolute top-1/2 left-1/3 w-40 h-40 rounded-full
                      opacity-20"
           style={{ background: 'var(--dept)', filter: 'blur(40px)' }} />
    </div>
  );
}
```

### Adapting the login panel per app

The left panel gradient and shapes adapt via CSS variables. Change the feel by overriding:

```css
/* Inventory app — ops/cyan dept */
[data-dept="ops"] {
  --gradient-mesh:
    radial-gradient(ellipse at 20% 50%, #06B6D4 0%, transparent 60%),
    radial-gradient(ellipse at 80% 20%, #1A3A6E 0%, transparent 55%),
    linear-gradient(135deg, #0F2348 0%, #1A3A6E 100%);
}

/* CRM app — sales/amber dept */
[data-dept="sales"] {
  --gradient-mesh:
    radial-gradient(ellipse at 20% 50%, #F59E0B 0%, transparent 60%),
    radial-gradient(ellipse at 80% 20%, #1A3A6E 0%, transparent 55%),
    linear-gradient(135deg, #0F2348 0%, #1A3A6E 100%);
}
```

---

## THE PROVELI BAR

The Proveli Bar appears at the top of every app — 54px height.

```
[Proveli mark] PRO·VELI | [App Name] [Dept ●] [Brand]          [⋮⋮⋮] [JD]
─────────────────────────────────────────────────────────────────────────
                                                              2.5px dept color
```

```typescript
// components/proveli-bar.tsx
export function ProveliBar({ appName, dept, brand, user }: ProveliBarProps) {
  return (
    <nav className="sticky top-0 z-50 bg-white border-b border-gray-200 h-[54px] px-6
                    flex items-center justify-between relative"
         aria-label="Proveli navigation">
      {/* Left */}
      <div className="flex items-center gap-3">
        <a href="https://proveli-app.com" className="flex items-center gap-2">
          <ProveliOrbitalMark className="w-7 h-7" />
          <span className="text-xs font-bold tracking-widest uppercase">
            <span style={{ color: '#1A3A6E' }}>PRO</span>
            <span style={{ color: '#8A9CB5' }}>VELI</span>
          </span>
        </a>
        <div className="w-px h-5 bg-gray-200" />
        <span className="text-sm font-medium text-gray-700">{appName}</span>
        {dept && <DeptPill dept={dept} />}
        {brand && <BrandPill brand={brand} />}
      </div>

      {/* Right */}
      <div className="flex items-center gap-2">
        <AppSwitcher />
        <UserAvatar user={user} dept={dept} />
      </div>

      {/* Dept color accent — bottom edge */}
      <div className="absolute bottom-0 left-0 right-0 h-[2.5px]"
           style={{ background: 'var(--dept)' }} />
    </nav>
  );
}
```

---

## COMPONENT PATTERNS

### Card (with gradient)
```typescript
// Resting card — subtle gradient depth
<div className="rounded-xl border border-gray-100 bg-gradient-to-br from-white to-blue-50/30
                shadow-sm hover:shadow-md transition-shadow p-6">
  {children}
</div>

// Stat card — dept color accent
<div className="rounded-xl border border-gray-100 bg-white shadow-sm p-5
                border-l-4" style={{ borderLeftColor: 'var(--dept)' }}>
  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
  <p className="text-3xl font-bold mt-1" style={{ color: 'var(--dept-dark)' }}>{value}</p>
</div>
```

### Page background
```typescript
// Subtle gradient page background — barely perceptible
<div className="min-h-screen bg-gradient-to-br from-white via-blue-50/20 to-white">
  {children}
</div>
```

### Empty state
```typescript
<div className="flex flex-col items-center justify-center rounded-xl
                border border-dashed border-gray-200
                bg-gradient-to-br from-white to-gray-50/50 p-12 text-center">
  <div className="p-3 rounded-full bg-gray-100 mb-4">
    <Icon className="w-6 h-6 text-gray-400" />
  </div>
  <h3 className="text-sm font-medium text-gray-900">No {items} yet</h3>
  <p className="text-xs text-gray-500 mt-1 max-w-xs">
    Get started by creating your first {item}.
  </p>
  <Button size="sm" className="mt-4">Create {item}</Button>
</div>
```

### Page header
```typescript
<div className="flex items-center justify-between pb-6 border-b border-gray-100">
  <div>
    <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">{title}</h1>
    {description && (
      <p className="text-sm text-gray-500 mt-1">{description}</p>
    )}
  </div>
  <div className="flex items-center gap-3">{actions}</div>
</div>
```

---

## SPACING

Based on 4px unit. Always use Tailwind spacing scale — no arbitrary values.

```
Micro:     gap-1  (4px)   icon-to-text
Small:     gap-2  (8px)   related elements
Medium:    gap-4  (16px)  between components
Large:     gap-6  (24px)  between sections
XL:        gap-8  (32px)  major sections
Page pad:  px-4 sm:px-6 lg:px-8
```

---

## RADIUS & SHADOWS

```css
--radius-sm:  4px    /* inputs, badges */
--radius-md:  8px    /* buttons */
--radius-lg:  12px   /* modals, panels */
--radius-xl:  16px   /* cards */
--radius-2xl: 24px   /* large containers, login card */

/* Shadows — very light, never dramatic */
--shadow-sm: 0 1px 3px rgb(0 0 0 / 0.06);
--shadow-md: 0 4px 20px rgb(0 0 0 / 0.08);
--shadow-lg: 0 10px 40px rgb(0 0 0 / 0.10);
```

---

## MOTION

```css
/* Use only on transform + opacity — never layout properties */
--ease-default: cubic-bezier(0.4, 0, 0.2, 1);
--ease-out:     cubic-bezier(0, 0, 0.2, 1);   /* elements entering */
--ease-spring:  cubic-bezier(0.34, 1.56, 0.64, 1); /* playful bounce */

--duration-fast:   100ms  /* hover states */
--duration-normal: 200ms  /* most transitions */
--duration-slow:   300ms  /* modals, drawers */
```

Hub tile hover: `translateY(-2px)` + shadow upgrade
Button hover: `translateY(-1px)` on primary actions
Page load: staggered `fadeUp` — 80ms delay between elements

Always include:
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## ACCESSIBILITY

- WCAG 2.1 AA minimum on all text/background pairs
- Focus rings always visible: `outline: 2px solid var(--proveli-500); outline-offset: 2px`
- Color never the only differentiator — always pair with icon or label
- Minimum touch target: 44×44px on mobile
- All images have `alt` attributes

---

## NEW APP CHECKLIST

```
Identity:
  ✓ data-dept set on root element
  ✓ data-brand set (if brand-specific)
  ✓ APP_NAME set in env for admin checks

Proveli Bar:
  ✓ ProveliBar component present on every authenticated page
  ✓ 2.5px dept accent on bottom edge
  ✓ Logo links to https://proveli-app.com

Login:
  ✓ Split-screen layout — left gradient panel, right form panel
  ✓ AuthShapes floating decorative elements
  ✓ Gradient adapted to dept color
  ✓ Feature callouts relevant to this app

Design:
  ✓ No dark mode implemented
  ✓ No hardcoded hex colors — only CSS variables
  ✓ Subtle gradient on page background
  ✓ DM Sans for UI, Playfair Display for headlines
  ✓ Semantic colors for success/warning/error — not dept colors
  ✓ NEXT_PUBLIC_NAV_LAYOUT set in .env.local and .env.example
  ✓ Both layout shells exist (TopNavLayout + SideNavLayout)
  ✓ Sidebar active states use var(--dept) — not hardcoded colors
```

---

## NAV LAYOUT SYSTEM

Nav layout is set per app via `NEXT_PUBLIC_NAV_LAYOUT`. See `docs/ai/ui-patterns.md` for full implementation patterns.

### topnav — Visual spec

```
ProveliBar (54px, white, dept accent bottom)
Sub-nav bar (44px, white, border-bottom)
  └─ Tab items: dept color bottom border on active, gray text on inactive
     Scrollable horizontally on mobile — never wraps to two lines
Full-width content area — max-w-7xl centered, px-4 sm:px-6 lg:px-8
```

### sidenav — Visual spec

```
ProveliBar (54px, white, dept accent bottom) — full width

└─ Sidebar (240px–256px wide)          └─ Content area (flex-1)
   White background                        Full height
   Right border: 1px border-gray-100       px-4 py-6 sm:px-6 lg:px-8
   Subtle backdrop blur                    max-w-7xl mx-auto

   Section label:
     10px, uppercase, tracking-widest
     text-gray-400

   Nav item — default:
     text-gray-600, font-normal
     hover: bg-gray-50

   Nav item — active:
     bg: color-mix(in srgb, var(--dept) 10%, transparent)
     text: var(--dept-dark)
     left edge: 3px bar in var(--dept)
     icon: var(--dept)

   Badge (counts/alerts):
     bg-gray-100, text-gray-600
     rounded-full, 20px min-width

   Footer:
     border-top, app name in text-gray-400
```

### Dept color in sidebar active states

The sidebar active item always uses `var(--dept)` — never hardcoded blue. This means the same sidebar component automatically adapts its active color to whichever department the app belongs to.

```
ops app (cyan):        active bg = cyan/10%, bar = #06B6D4
sales app (amber):     active bg = amber/10%, bar = #F59E0B
finance app (green):   active bg = green/10%, bar = #059669
it app (indigo):       active bg = indigo/10%, bar = #6366F1
```

### Which layout to choose

| App characteristic | Recommended layout |
|---|---|
| 3 or fewer main sections | `topnav` |
| 4+ main sections | `sidenav` |
| Primarily data entry / forms | `topnav` |
| Heavy navigation between sections | `sidenav` |
| Mobile-first usage expected | `topnav` |
| Desktop-primary (inventory, CRM) | `sidenav` |
| Micro app / single-purpose tool | `topnav` |
| Full-featured platform app | `sidenav` |

```
✓ Use CSS variables — never hardcode hex values
✓ Use dept gradient tints for card/section backgrounds
✓ Use Playfair Display for hero and login headings
✓ Adapt the login gradient to each app's dept color
✓ Keep gradients subtle on surfaces — dramatic only on dark panels
✓ Light mode always — never implement dark mode
✓ Set NEXT_PUBLIC_NAV_LAYOUT per app — topnav or sidenav
✓ Use var(--dept) for sidebar and top-nav active states

✗ Don't use dark mode
✗ Don't hardcode hex — use tokens
✗ Don't use dramatic gradients on light surfaces — looks cheap
✗ Don't mix spacing conventions — Tailwind scale only
✗ Don't use Inter, Roboto, Arial as display faces
✗ Don't use color alone for status — always icon + color + label
✗ Don't put dept color on large background areas — pale tints only
✗ Don't hardcode blue for nav active states — always var(--dept)
✗ Don't show sidebar inline on mobile — always a drawer below lg:
```
