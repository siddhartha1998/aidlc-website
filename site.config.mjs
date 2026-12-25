// Site configuration: brand, repository, navigation and the data the landing page is built from.
// Edit this file to rename the site, point at another repository, or reorder the docs.

export default {
  // The brand. The command, its files and the repositories keep the name aidlc.
  name: 'AA-SDLC',
  fullName: 'AA-SDLC',
  tagline: 'The Agent-Assisted Software Development Life Cycle',
  description:
    'AA-SDLC, the Agent-Assisted Software Development Life Cycle: one framework any project adopts, in any language, with any AI coding agent. Every role gets a defined part in the cycle, the agents get guardrails that bind them, and every phase has an owner who signs its output.',

  // Where the framework's source lives. Links to files the site does not render go here.
  repo: 'https://github.com/siddhartha1998/aidlc-framework',
  rawBase: 'https://raw.githubusercontent.com/siddhartha1998/aidlc-framework',

  // Optional: the public URL the site is served from (used for sitemap.xml and canonical links).
  // Leave empty to skip both. Can also be set with SITE_URL=https://docs.example.com npm run build
  siteUrl: process.env.SITE_URL || '',

  // Docs sidebar. `src` is the path inside content/ (mirrors the framework repository),
  // `slug` is where the page is published under docs/.
  nav: [
    {
      title: 'Start here',
      items: [
        { src: 'README.md', slug: '', title: 'Overview' },
        { src: 'docs/GETTING-STARTED.md', slug: 'getting-started', title: 'Getting started' },
        { src: 'docs/ADOPTION.md', slug: 'adoption', title: 'Adopting in a project' },
        { src: 'docs/CONNECT.md', slug: 'connect', title: 'Board & repo connection' },
        { src: 'CONTRIBUTING.md', slug: 'contributing', title: 'Contributing' },
      ],
    },
    {
      title: 'Concepts',
      items: [
        { src: 'docs/SDLC-PHASES.md', slug: 'sdlc-phases', title: 'SDLC phases' },
        { src: 'docs/ROLES.md', slug: 'roles', title: 'Roles & permissions' },
        { src: 'docs/ARCHITECTURE.md', slug: 'architecture', title: 'Architecture' },
      ],
    },
    {
      title: 'Role guides',
      items: [
        { src: 'docs/guides/ba.md', slug: 'guides/ba', title: 'BA / Product Owner' },
        { src: 'docs/guides/architect.md', slug: 'guides/architect', title: 'Architect' },
        { src: 'docs/guides/developer.md', slug: 'guides/developer', title: 'Developer' },
        { src: 'docs/guides/qa.md', slug: 'guides/qa', title: 'QA' },
        { src: 'docs/guides/tech-lead.md', slug: 'guides/tech-lead', title: 'Tech Lead' },
        { src: 'docs/guides/pm.md', slug: 'guides/pm', title: 'PM / Scrum Master' },
        { src: 'docs/guides/ops.md', slug: 'guides/ops', title: 'Release / Ops' },
      ],
    },
    {
      title: 'Reference',
      items: [
        { src: 'docs/CONFIGURATION.md', slug: 'configuration', title: 'Configuration (aidlc.yaml)' },
        { src: 'docs/AGENTS.md', slug: 'agents', title: 'AI agent support' },
        { src: 'stacks/README.md', slug: 'stacks', title: 'Language stacks' },
        { generated: 'workflows', slug: 'workflows', title: 'Workflow catalog' },
        { generated: 'templates', slug: 'templates', title: 'Artifact templates' },
      ],
    },
    {
      title: 'Standards',
      items: [
        { src: 'standards/git/GIT-STANDARD.md', slug: 'standards/git', title: 'Git standard' },
        { src: 'standards/code/CODE-STANDARD.md', slug: 'standards/code', title: 'Code standard' },
        { src: 'standards/security/SECURITY-STANDARD.md', slug: 'standards/security', title: 'Security standard' },
      ],
    },
    {
      title: 'Project',
      items: [{ src: 'CHANGELOG.md', slug: 'changelog', title: 'Changelog' }],
    },
  ],

  // Landing page: the lifecycle, from the framework's README.
  phases: [
    { n: 0, name: 'Onboard', owner: 'Tech Lead', workflows: ['aidlc init', 'aidlc doctor', 'requirements-from-code', 'map-codebase', 'remember'], gate: '`aidlc doctor` clean', blurb: 'Adopt the framework in a new or existing repo. The wizard writes the config, the agent context, hooks, standards and a CI pipeline.' },
    { n: 1, name: 'Requirements', owner: 'BA', workflows: ['import-sources', 'write-brd', 'write-prd', 'review-artifact'], gate: 'BRD + PRD verdict READY; `trace-check --plan` clean', blurb: 'Sources become a BRD and a PRD with numbered requirements, each one traced back to where it came from.' },
    { n: 2, name: 'Design', owner: 'Architect', workflows: ['write-design', 'review-design', 'tech-stack-decision', 'write-adr', 'threat-model'], gate: 'Design READY; ADRs accepted; threat model for high-risk scope', blurb: 'Decisions go in a file, not in chat. High-risk paths need an ADR or threat model, and CI checks that they have one.' },
    { n: 3, name: 'Backlog & Plan', owner: 'BA · PM · QA', workflows: ['refine-backlog', 'write-story', 'test-plan', 'sprint-plan'], gate: 'Definition of Ready', blurb: 'Stories with Given/When/Then criteria. The story gate refuses generated code until the criteria exist.' },
    { n: 4, name: 'Build', owner: 'Developer', workflows: ['start-work', 'plan-change', 'implement', 'review-code', 'debug', 'explain-change', 'document-change', 'story-complete', 'fix-build'], gate: 'Plan approved before code; every AC met, developer review written', blurb: 'The agent weighs at least two approaches for performance and scalability and proposes a plan. The developer refines it and approves it, and then the agent builds exactly that plan, one criterion at a time, test first.' },
    { n: 5, name: 'Test', owner: 'QA', workflows: ['test-plan', 'automate-tests', 'trace-check', 'raise-bug', 'qa-signoff'], gate: 'Sign-off PASS', blurb: 'Every acceptance criterion maps to a test case and to test code. The trace check shows any criterion without a test.' },
    { n: 6, name: 'Review & Merge', owner: 'Dev + Reviewer', workflows: ['create-pr', 'fix-build'], gate: 'CI green (coverage, design check, AI review) + human approval', blurb: 'The pull request enforces the process for everyone: coverage, the design check and an AI code review.' },
    { n: 7, name: 'Release', owner: 'Ops', workflows: ['release-plan', 'go-live-check'], gate: 'Go-live GO, signed', blurb: 'Release notes, a rollback plan and a go-live checklist, signed by a named person.' },
    { n: 8, name: 'Operate & Learn', owner: 'Ops · PM · all', workflows: ['incident', 'sprint-review', 'status-report', 'remember'], gate: 'Actions owned, lessons in memory', blurb: 'Incidents and retros end with owned actions, and lessons go into project memory that every agent reads.' },
  ],

  agents: [
    { tier: 1, name: 'Claude Code', how: 'Native hooks on all five events' },
    { tier: 1, name: 'Antigravity CLI', how: 'Native hooks in .agents/hooks.json' },
    { tier: 1, name: 'OpenAI Codex', how: 'Native hooks; edits arrive as apply_patch' },
    { tier: 1, name: 'Cursor', how: 'Native hooks; prompt hook can block' },
    { tier: 1, name: 'GitHub Copilot', how: 'Pre-tool, post-tool and stop hooks' },
    { tier: 1, name: 'Gemini CLI', how: 'Native hooks (legacy)' },
    { tier: 2, name: 'Windsurf', how: 'AGENTS.md + pre-commit + CI' },
    { tier: 2, name: 'Cline', how: 'AGENTS.md + pre-commit + CI' },
    { tier: 2, name: 'Aider', how: 'AGENTS.md + pre-commit + CI' },
    { tier: 2, name: 'Junie', how: 'AGENTS.md + pre-commit + CI' },
    { tier: 2, name: 'Amazon Q', how: 'AGENTS.md + pre-commit + CI' },
  ],
};
