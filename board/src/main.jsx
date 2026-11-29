import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Card } from "@astryxdesign/core/Card";
import { Badge } from "@astryxdesign/core/Badge";
import { Text } from "@astryxdesign/core/Text";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import issues from "./issues.json";

const COLS = ["todo", "doing", "done"];
const t0 = performance.now();

function Board() {
  const [sel, setSel] = useState(0);
  const [assigned, setAssigned] = useState({});
  const selRef = useRef(0);
  const asRef = useRef({});
  useEffect(() => {
    const on = (e) => {
      if (e.key === "j") selRef.current = Math.min(selRef.current + 1, issues.length - 1);
      else if (e.key === "k") selRef.current = Math.max(selRef.current - 1, 0);
      else if (e.key === "a") asRef.current = { ...asRef.current, [issues[selRef.current].id]: true };
      else return;
      window.__board = { sel: selRef.current, assigned: asRef.current };
      setSel(selRef.current);
      setAssigned(asRef.current);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.renderMs = String(Math.round(performance.now() - t0));
  });
  return (
    <HStack gap="4" align="start">
      {COLS.map((c) => (
        <VStack key={c} gap="2" data-col={c}>
          <Heading level={3}>{c}</Heading>
          {issues.filter((i) => i.status === c).map((i) => (
            <Card key={i.id} data-card={i.id} data-selected={issues[sel].id === i.id}>
              <Text>{i.title}</Text>
              <Badge>{assigned[i.id] ? "agent" : i.id}</Badge>
            </Card>
          ))}
        </VStack>
      ))}
    </HStack>
  );
}

createRoot(document.getElementById("root")).render(<Theme theme={neutralTheme}><Board /></Theme>);

if (location.search.includes("selftest")) {
  setTimeout(() => {
    const press = (k) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
    press("j"); press("j"); press("k"); press("a");
    setTimeout(() => {
      const ok = window.__board.sel === 1 && window.__board.assigned["ENG-2"] === true;
      document.documentElement.dataset.shortcuts = ok ? "ok" : "fail";
    }, 50);
  }, 100);
}
