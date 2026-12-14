"use client";
// 나 탭 설정 "내 저장과 방문을 모두의 지도 숫자에서 빼기" (T12.11, SET-07, CROWD-02, 06, D-49).
// 누르면 바로 바뀌고(낙관적) 서버 액션이 본인 행에 저장한다. 실패하면 되돌리고 토스트로 알린다. 오프라인이면 잠근다.
import { useState } from "react";
import { saveCrowdOptOutAction } from "@/app/(app)/me/actions";
import { toast } from "@/components/ui/lazy-toaster";
import { meCopy } from "@/copy/me";
import { useOnlineStatus } from "@/lib/network";
import { ToggleRow } from "./display-settings";

const copy = meCopy.crowd;

export function CrowdOptOutRow({ initial }: { initial: boolean }) {
  const online = useOnlineStatus();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function change(next: boolean) {
    if (busy) return;
    setOn(next);
    setBusy(true);
    const result = await saveCrowdOptOutAction({ optOut: next }).catch(
      () => ({ ok: false }) as const,
    );
    setBusy(false);
    if (!result.ok) {
      setOn(!next);
      void toast.error(copy.saveError);
    }
  }

  return (
    <ToggleRow
      label={copy.label}
      body={online ? copy.body : copy.offline}
      checked={on}
      disabled={!online || busy}
      onChange={(v) => void change(v)}
    />
  );
}
