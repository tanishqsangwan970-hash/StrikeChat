import type { BotConfig, Channel, PublicUser, ServerItem } from '../types';

export function isServerOwnerOrAdmin(
  user: PublicUser | null | undefined,
  server: ServerItem | null | undefined
): boolean {
  if (!user || !server) return false;
  return Boolean(user.isOwner || server.ownerId === user.id);
}

export function getUserServerRoleIds(
  user: PublicUser | null | undefined,
  server: ServerItem | null | undefined
): string[] {
  if (!user || !server) return [];
  const raw = server.memberRoles?.[user.id];
  return Array.isArray(raw) ? raw : [];
}

export function canViewChannel(
  user: PublicUser | null | undefined,
  server: ServerItem | null | undefined,
  channel: Channel | null | undefined
): boolean {
  if (!channel) return false;
  if (!user || !server) return !channel.isPrivate && channel.everyoneCanView !== false;
  if (isServerOwnerOrAdmin(user, server)) return true;

  const userRoles = getUserServerRoleIds(user, server);
  const allowedView = Array.isArray(channel.allowedViewRoleIds) ? channel.allowedViewRoleIds : [];
  const allowedSend = Array.isArray(channel.allowedSendRoleIds) ? channel.allowedSendRoleIds : [];

  const hasExplicitRoleAccess = userRoles.some(
    (rid) => allowedView.includes(rid) || allowedSend.includes(rid)
  );

  if (channel.isPrivate || channel.everyoneCanView === false) {
    return hasExplicitRoleAccess;
  }
  return true;
}

export function canSendInChannel(
  user: PublicUser | null | undefined,
  server: ServerItem | null | undefined,
  channel: Channel | null | undefined
): boolean {
  if (!channel) return false;
  if (!user || !server) return false;
  if (isServerOwnerOrAdmin(user, server)) return true;
  if (!canViewChannel(user, server, channel)) return false;

  if (channel.everyoneCanSend === false) {
    const userRoles = getUserServerRoleIds(user, server);
    const allowedSend = Array.isArray(channel.allowedSendRoleIds) ? channel.allowedSendRoleIds : [];
    return userRoles.some((rid) => allowedSend.includes(rid));
  }
  return true;
}

export function getViewableChannels(
  user: PublicUser | null | undefined,
  server: ServerItem | null | undefined
): Channel[] {
  if (!server) return [];
  return server.channels.filter((ch) => canViewChannel(user, server, ch));
}

export function doesBotApplyToChannel(
  config: BotConfig | null | undefined,
  channelId: string
): boolean {
  if (!config || !config.enabled) return false;
  if (config.scope === 'selected') {
    const active = Array.isArray(config.activeChannelIds) ? config.activeChannelIds : [];
    if (active.length > 0) return active.includes(channelId);
    return Boolean(config.logChannelId && config.logChannelId === channelId);
  }
  return true;
}

export function getBotPublishChannelIds(
  config: BotConfig | null | undefined,
  server: ServerItem
): string[] {
  const validTextIds = new Set(server.channels.filter((c) => c.type === 'text').map((c) => c.id));
  if (config?.scope === 'selected') {
    const selected = (config.activeChannelIds || []).filter((id) => validTextIds.has(id));
    if (selected.length > 0) return selected;
  }
  if (config?.logChannelId && validTextIds.has(config.logChannelId)) {
    return [config.logChannelId];
  }
  const first = server.channels.find((c) => c.type === 'text');
  return first ? [first.id] : [];
}
