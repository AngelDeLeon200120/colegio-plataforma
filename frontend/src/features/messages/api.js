import { api, apiUpload } from '@/lib/apiClient';

function toForm(fields, files = []) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null && value !== '') form.append(key, String(value));
  }
  files.forEach((file) => form.append('files', file));
  return form;
}

export const messagesApi = {
  list: ({ topic, reason } = {}) => {
    const params = new URLSearchParams();
    if (topic) params.set('topic', topic);
    if (reason) params.set('reason', reason);
    const query = params.toString();
    return api(`/messages/threads${query ? `?${query}` : ''}`);
  },
  get: (threadId) => api(`/messages/threads/${threadId}`),
  unreadCount: () => api('/messages/unread-count'),
  recipients: () => api('/messages/recipients'),
  create: ({ files = [], ...fields }) => apiUpload('/messages/threads', toForm(fields, files)),
  reply: (threadId, { body, files = [] }) => apiUpload(`/messages/threads/${threadId}/messages`, toForm({ body }, files)),
};
