export const hero = {
  eyebrow: 'Rebuilding · Tools only, zero file hosting',
  titleLead: 'Pure tools for',
  titleAccent: 'clean',
  titleTail: '3D printing, rebuilt',
  lede:
    'STLACCESS is being rebuilt into a fast, brand-free toolkit for hobby and semi-pro 3D printing. Expect practical calculators, calibration math, and local browser utilities — with no hosted models and no file downloads.',
  primaryCta: 'Bookmark this page',
  secondaryCta: 'See build progress',
} as const;

export const features = [
  {
    icon: 'bolt',
    title: 'Hobby & semi-pro tools',
    body: 'Focused utilities for everyday makers and small print setups — volumetric flow limits, layer-step math, tolerances, and print estimators.',
  },
  {
    icon: 'lock',
    title: 'Tools only — no file hosting',
    body: 'No 3D model library, no STL repositories, and nothing hosted for download. Any utility that inspects your own file runs locally in your browser.',
  },
  {
    icon: 'gear',
    title: 'Hardware & brand agnostic',
    body: 'Clean physics, geometry, and calibration math that works across any printer, nozzle size, or material — with zero accounts or bloat.',
  },
] as const;

export type FeatureIcon = (typeof features)[number]['icon'];

export const progressItems = [
  {
    label: 'Legacy pages retired',
    meta: 'Clean reset from old redirects and brand-specific pages',
    status: 'done',
    tag: 'Done',
  },
  {
    label: 'Tools-only scope defined',
    meta: 'Hobby & semi-pro 3D printing math — zero file hosting',
    status: 'done',
    tag: 'Done',
  },
  {
    label: 'Core architecture & first tool wave',
    meta: 'Building lightweight calculators and client-side mesh tools',
    status: 'doing',
    tag: 'In progress',
  },
  {
    label: 'Initial tools go live',
    meta: 'Calibration math, slicer physics, scaling & volume estimators',
    status: 'todo',
    tag: 'Upcoming',
  },
  {
    label: 'Tool request form opens',
    meta: 'Suggest new 3D printing calculators & utilities after launch',
    status: 'todo',
    tag: 'Upcoming',
  },
] as const;

export const requestSteps = [
  {
    num: '1',
    title: 'Spot a math gap',
    body: 'A tedious print calculation you do by hand — flow limits, resin lift timing, unit mismatches, or tolerance offsets.',
  },
  {
    num: '2',
    title: 'Submit it at launch',
    body: 'Once the request channel opens with v2, send a short description — one clear problem, one clean tool.',
  },
  {
    num: '3',
    title: 'Use it in your browser',
    body: 'If it fits the tools-only scope and pure math approach, it gets added free for everyone.',
  },
] as const;

export const faqs = [
  {
    q: 'Does STLACCESS host or offer 3D models or STL files to download?',
    a: 'No. STLACCESS is strictly a tools and calculators site. We do not host, index, share, or distribute 3D models or printable files of any kind.',
  },
  {
    q: 'What happens when a tool inspects one of my own STL files?',
    a: 'Every file-based utility (such as checking dimensions, mesh volume, or unit scale) runs 100% locally inside your browser. Your files never leave your device and are never uploaded or stored on any server.',
  },
  {
    q: 'Who are the new tools built for?',
    a: 'Hobbyists, tinkerers, and semi-pro 3D printing setups who want fast, accurate, brand-agnostic math — covering things like volumetric flow, stepper layer heights, filament estimation, shrinkage compensation, and fit clearances.',
  },
  {
    q: 'Will STLACCESS stay free and account-free?',
    a: 'Yes. Every calculator and browser utility on STLACCESS will be free to use with no sign-ups, no subscriptions, and no paywalls.',
  },
  {
    q: 'What happened to the old pages?',
    a: 'They were retired so the site could start fresh as a clean, general-purpose 3D printing toolset without narrow, brand-specific content.',
  },
] as const;
