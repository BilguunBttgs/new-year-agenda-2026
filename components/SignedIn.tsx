"use client";

import { useEffect, useState } from "react";
import Login from "@/components/Login";
import { AgendaMenu } from "@/components/AgendaList";
import { checkSession } from "@/lib/auth";

/** Shows its children only to a signed-in student; everyone else gets the sign-in page. Signed-in pages get the agenda menu. */
export default function SignedIn({ children, agendaMenu = true }: { children: React.ReactNode; agendaMenu?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  useEffect(() => {
    checkSession().then(setSignedIn);
  }, []);
  if (signedIn === null) return null;
  if (!signedIn) return <Login onDone={() => setSignedIn(true)} />;
  return (
    <>
      {children}
      {agendaMenu && <AgendaMenu />}
    </>
  );
}
