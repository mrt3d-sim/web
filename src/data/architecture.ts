import type { MessageKey } from '../i18n/catalog';

export type ArchNodeId =
  | 'simulator'
  | 'rabbitmq'
  | 'api'
  | 'postgresql'
  | 'dashboard'
  | 'viewer'
  | 'web'
  | 'cms'
  | 'auth'
  | 'api-docs'
  | 'caddy'
  | 'google'
  | 'resend'
  | 'github'
  | 'r2';

/** The shape a node is drawn with; `entry` is the band every browser request crosses, `external` a service outside the stack. */
export type ArchKind = 'app' | 'service' | 'database' | 'queue' | 'entry' | 'external';
export type ArchNode = { id: ArchNodeId; kind: ArchKind; labelKey: MessageKey; techKey: MessageKey };
/** An arrow shows which way data flows, not who asks for it: `auth` gives its public keys to `api`. Undirected: both ways. */
export type ArchEdge = { from: ArchNodeId; to: ArchNodeId; labelKey: MessageKey; undirected?: boolean };

export const ARCH_NODES: readonly ArchNode[] = [
  { id: 'simulator', kind: 'service', labelKey: 'arch.node.simulator', techKey: 'arch.tech.simulator' },
  { id: 'rabbitmq', kind: 'queue', labelKey: 'arch.node.rabbitmq', techKey: 'arch.tech.rabbitmq' },
  { id: 'api', kind: 'service', labelKey: 'arch.node.api', techKey: 'arch.tech.api' },
  { id: 'postgresql', kind: 'database', labelKey: 'arch.node.postgresql', techKey: 'arch.tech.postgresql' },
  { id: 'dashboard', kind: 'app', labelKey: 'arch.node.dashboard', techKey: 'arch.tech.dashboard' },
  { id: 'viewer', kind: 'app', labelKey: 'arch.node.viewer', techKey: 'arch.tech.viewer' },
  { id: 'web', kind: 'app', labelKey: 'arch.node.web', techKey: 'arch.tech.web' },
  { id: 'cms', kind: 'service', labelKey: 'arch.node.cms', techKey: 'arch.tech.cms' },
  { id: 'auth', kind: 'service', labelKey: 'arch.node.auth', techKey: 'arch.tech.auth' },
  { id: 'api-docs', kind: 'app', labelKey: 'arch.node.apiDocs', techKey: 'arch.tech.apiDocs' },
  { id: 'caddy', kind: 'entry', labelKey: 'arch.node.caddy', techKey: 'arch.tech.caddy' },
  { id: 'google', kind: 'external', labelKey: 'arch.node.google', techKey: 'arch.tech.google' },
  { id: 'resend', kind: 'external', labelKey: 'arch.node.resend', techKey: 'arch.tech.resend' },
  { id: 'github', kind: 'external', labelKey: 'arch.node.github', techKey: 'arch.tech.github' },
  { id: 'r2', kind: 'external', labelKey: 'arch.node.r2', techKey: 'arch.tech.r2' },
];

export const ARCH_EDGES: readonly ArchEdge[] = [
  { from: 'simulator', to: 'rabbitmq', labelKey: 'arch.edge.deltas' },
  { from: 'rabbitmq', to: 'api', labelKey: 'arch.edge.events' },
  { from: 'api', to: 'rabbitmq', labelKey: 'arch.edge.commands' },
  { from: 'rabbitmq', to: 'simulator', labelKey: 'arch.edge.commands' },
  { from: 'api', to: 'postgresql', labelKey: 'arch.edge.data', undirected: true },
  { from: 'api', to: 'dashboard', labelKey: 'arch.edge.websocketRest' },
  { from: 'api', to: 'viewer', labelKey: 'arch.edge.websocket' },
  { from: 'dashboard', to: 'api', labelKey: 'arch.edge.restControls' },
  { from: 'viewer', to: 'api', labelKey: 'arch.edge.rest' },
  { from: 'web', to: 'dashboard', labelKey: 'arch.edge.links' },
  { from: 'web', to: 'viewer', labelKey: 'arch.edge.links' },
  { from: 'web', to: 'api-docs', labelKey: 'arch.edge.links' },
  { from: 'web', to: 'cms', labelKey: 'arch.edge.links' },
  { from: 'cms', to: 'postgresql', labelKey: 'arch.edge.content', undirected: true },
  { from: 'cms', to: 'web', labelKey: 'arch.edge.release' },
  { from: 'auth', to: 'dashboard', labelKey: 'arch.edge.session' },
  { from: 'auth', to: 'viewer', labelKey: 'arch.edge.session' },
  { from: 'auth', to: 'cms', labelKey: 'arch.edge.signInAccounts', undirected: true },
  { from: 'auth', to: 'api', labelKey: 'arch.edge.publicKeys' },
  { from: 'auth', to: 'postgresql', labelKey: 'arch.edge.accounts', undirected: true },
  { from: 'auth', to: 'rabbitmq', labelKey: 'arch.edge.accountEvents' },
  { from: 'google', to: 'auth', labelKey: 'arch.edge.google', undirected: true },
  { from: 'auth', to: 'resend', labelKey: 'arch.edge.mail' },
  { from: 'cms', to: 'github', labelKey: 'arch.edge.commit' },
  { from: 'postgresql', to: 'r2', labelKey: 'arch.edge.backup' },
];
