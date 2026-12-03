import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSocket } from '@/context/SocketContext';
import { pulseApi } from '../api/pulseApi';

export const PULSE_QUERY_KEY = ['campus-pulse'];
export const QUIET_ROOMS_QUERY_KEY = ['quiet-study-rooms'];

export function useCampusPulse() {
  const queryClient = useQueryClient();
  const { socket } = useSocket() || {};

  useEffect(() => {
    if (!socket) return;
    const handleUpdate = () => {
      queryClient.invalidateQueries({ queryKey: PULSE_QUERY_KEY });
    };
    socket.on('crowd_pulse_updated', handleUpdate);
    return () => socket.off('crowd_pulse_updated', handleUpdate);
  }, [socket, queryClient]);

  return useQuery({
    queryKey: PULSE_QUERY_KEY,
    queryFn: pulseApi.getPulse,
    refetchInterval: 30000,
  });
}

export function useReportSpotStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: pulseApi.reportSpotStatus,
    onSuccess: (data) => {
      if (data?.spot) {
        queryClient.setQueryData(PULSE_QUERY_KEY, (old) => {
          if (!old?.spots) return old;
          return {
            ...old,
            spots: old.spots.map((s) => (s._id === data.spot._id ? data.spot : s)),
          };
        });
      }
      queryClient.invalidateQueries({ queryKey: PULSE_QUERY_KEY });
    },
  });
}

export function useDeleteSpotReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: pulseApi.deleteSpotReport,
    onSuccess: (data) => {
      if (data?.spot) {
        queryClient.setQueryData(PULSE_QUERY_KEY, (old) => {
          if (!old?.spots) return old;
          return {
            ...old,
            spots: old.spots.map((s) => (s._id === data.spot._id ? data.spot : s)),
          };
        });
      }
      queryClient.invalidateQueries({ queryKey: PULSE_QUERY_KEY });
    },
  });
}

export function useQuietStudyRooms(filters = {}) {
  const queryClient = useQueryClient();
  const { socket } = useSocket() || {};

  useEffect(() => {
    if (!socket) return;
    const handleRoomChange = () => {
      queryClient.invalidateQueries({ queryKey: QUIET_ROOMS_QUERY_KEY });
    };
    socket.on('room_status_changed', handleRoomChange);
    return () => socket.off('room_status_changed', handleRoomChange);
  }, [socket, queryClient]);

  return useQuery({
    queryKey: [...QUIET_ROOMS_QUERY_KEY, filters],
    queryFn: () => pulseApi.getQuietStudyRooms(filters),
    refetchInterval: 30000,
  });
}
