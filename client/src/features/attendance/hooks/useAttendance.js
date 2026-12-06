import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { attendanceApi } from '../api/attendanceApi';

export const attendanceKeys = {
  all: ['attendance'],
};

export function useAttendance() {
  return useQuery({
    queryKey: attendanceKeys.all,
    queryFn: attendanceApi.getAttendance,
  });
}

export function useSyncAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload = {}) => attendanceApi.syncAttendance(payload),
    onSuccess: (res) => {
      if (!res?.requiresVerification) {
        queryClient.setQueryData(attendanceKeys.all, res);
      }
    },
  });
}

export function useVerifySyncChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => attendanceApi.verifySyncChallenge(payload),
    onSuccess: (res) => {
      queryClient.setQueryData(attendanceKeys.all, res);
    },
  });
}

export function useUnlinkCredentials() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (clearCache = false) => attendanceApi.unlinkCredentials(clearCache),
    onSuccess: (res) => {
      queryClient.setQueryData(attendanceKeys.all, res);
    },
  });
}
