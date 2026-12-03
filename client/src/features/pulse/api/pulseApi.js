import api from '@/utils/api';

export const pulseApi = {
  getPulse: async () => {
    const { data } = await api.get('/pulse');
    return data;
  },

  reportSpotStatus: async ({ spotId, status }) => {
    const { data } = await api.post(`/pulse/${spotId}/report`, { status });
    return data;
  },

  deleteSpotReport: async (spotId) => {
    const { data } = await api.delete(`/pulse/${spotId}/report`);
    return data;
  },

  getQuietStudyRooms: async (params = {}) => {
    const { data } = await api.get('/pulse/quiet-rooms', { params });
    return data;
  },

  createSpot: async (payload) => {
    const { data } = await api.post('/pulse/spots', payload);
    return data;
  },
};
