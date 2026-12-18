import { useEffect, useState, useCallback } from "react";
import api, { errMsg } from "../services/api";

export default function useFetch(url, params = {}, enabled = true) {
  const [state, set] = useState({ data: null, pagination: null, loading: true, error: "" });
  const key = JSON.stringify(params);
  const load = useCallback(async () => {
    if (!enabled || !url) return;
    set((s) => ({ ...s, loading: true, error: "" }));
    try {
      const r = await api.get(url, { params: JSON.parse(key) });
      set({ data: r.data.data, pagination: r.data.pagination || null, loading: false, error: "" });
    } catch (e) {
      set({ data: null, pagination: null, loading: false, error: errMsg(e) });
    }
  }, [url, key, enabled]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
