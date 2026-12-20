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
  | 'api-docs';

export type ArchNode = { id: ArchNodeId; labelKey: MessageKey; techKey: MessageKey };
/** An arrow shows which way data flows, not who asks for it: `auth` gives its public keys to `api`. Undirected: both ways. */
export type ArchEdge = { from: ArchNodeId; to: ArchNodeId; labelKey: MessageKey; undirected?: boolean };

export const ARCH_NODES: readonly ArchNode[] = [
  { id: 'simulator', labelKey: 'arch.node.simulator', techKey: 'arch.tech.simulator' },
  { id: 'rabbitmq', labelKey: 'arch.node.rabbitmq', techKey: 'arch.tech.rabbitmq' },
  { id: 'api', labelKey: 'arch.node.api', techKey: 'arch.tech.api' },
  { id: 'postgresql', labelKey: 'arch.node.postgresql', techKey: 'arch.tech.postgresql' },
  { id: 'dashboard', labelKey: 'arch.node.dashboard', techKey: 'arch.tech.dashboard' },
  { id: 'viewer', labelKey: 'arch.node.viewer', techKey: 'arch.tech.viewer' },
  { id: 'web', labelKey: 'arch.node.web', techKey: 'arch.tech.web' },
  { id: 'cms', labelKey: 'arch.node.cms', techKey: 'arch.tech.cms' },
  { id: 'auth', labelKey: 'arch.node.auth', techKey: 'arch.tech.auth' },
  { id: 'api-docs', labelKey: 'arch.node.apiDocs', techKey: 'arch.tech.apiDocs' },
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
  { from: 'cms', to: 'web', labelKey: 'arch.edge.publish' },
  { from: 'auth', to: 'dashboard', labelKey: 'arch.edge.session' },
  { from: 'auth', to: 'viewer', labelKey: 'arch.edge.session' },
  { from: 'auth', to: 'cms', labelKey: 'arch.edge.signInAccounts', undirected: true },
  { from: 'auth', to: 'api', labelKey: 'arch.edge.publicKeys' },
  { from: 'auth', to: 'postgresql', labelKey: 'arch.edge.accounts', undirected: true },
  { from: 'auth', to: 'rabbitmq', labelKey: 'arch.edge.accountEvents' },
];
