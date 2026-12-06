import api from "@/utils/api";

export const attendanceApi = {
  getAttendance: () => api.get("/attendance").then((r) => r.data),
  syncAttendance: (payload = {}) =>
    api.post("/attendance/sync", payload).then((r) => r.data),
  verifySyncChallenge: (payload) =>
    api.post("/attendance/sync/verify", payload).then((r) => r.data),
  unlinkCredentials: (clearCache = false) =>
    api
      .delete("/attendance/credentials", { params: { clearCache } })
      .then((r) => r.data),
};
