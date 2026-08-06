export const WsEvents = {
  // Client -> Server
  SUBSCRIBE_MATCH: 'match:subscribe',
  UNSUBSCRIBE_MATCH: 'match:unsubscribe',
  JOIN_CHAT: 'chat:join',
  LEAVE_CHAT: 'chat:leave',
  SEND_CHAT: 'chat:message',
  TYPING_START: 'chat:typing:start',
  TYPING_STOP: 'chat:typing:stop',
  PING: 'ping',

  // Server -> Client
  SCORE_UPDATE: 'match:score_update',
  MATCH_EVENT: 'match:event',
  STATS_UPDATE: 'match:stats_update',
  STATUS_CHANGE: 'match:status_change',
  CHAT_MESSAGE: 'chat:message',
  USER_JOINED: 'chat:user_joined',
  USER_LEFT: 'chat:user_left',
  TYPING: 'chat:typing',
  PONG: 'pong',
  ERROR: 'error',
} as const;
