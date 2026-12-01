# Sidebar host appearance evidence

These screenshots are generated from the isolated Windows component-fixture renderer for Draft PR #54062. They contain fixture-only host labels and no account, repository, filesystem, or connection data.

- `sidebar-host-appearance-dark.png` compares the unchanged default host presentation with a cloud icon plus alias, an icon-only laptop host, and a name-only host.
- `sidebar-host-appearance-light.png` verifies the same states in the light theme.

The color-combination validation branch is [Moyf/sidebar-host-appearance-verify](https://github.com/Moyf/orca/tree/Moyf/sidebar-host-appearance-verify). It adds the #53232 color model and demonstrates two independently configured hosts: teal cloud with “Build server”, and purple laptop in icon-only mode with the accessible name “Studio Mac”.
