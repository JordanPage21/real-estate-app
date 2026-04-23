"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SearchForm({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = q.trim();
    const params = new URLSearchParams();
    if (trimmed) params.set("q", trimmed);
    const qs = params.toString();
    router.push(qs ? `/properties/search?${qs}` : "/properties/search");
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Input
        name="q"
        type="search"
        placeholder="Search by address, e.g. 1600 Pennsylvania Ave"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="max-w-md"
      />
      <Button type="submit">Search</Button>
    </form>
  );
}
