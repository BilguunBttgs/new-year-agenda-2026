"use client";

import { useEffect, useState } from "react";
import Login from "@/components/Login";
import { checkSession } from "@/lib/auth";

/** Shows its children only to a signed-in student; everyone else gets the sign-in page. */
export default function SignedIn({ children }: { children: React.ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  useEffect(() => {
    checkSession().then(setSignedIn);
  }, []);
  if (signedIn === null) return null;
  return signedIn ? children : <Login onDone={() => setSignedIn(true)} />;
}
