"use client";

import { useLayoutEffect } from "react";

/**
 * Event page tab content is tall. Shared admin shell scrolls a flex column that
 * also grows `main.flex-1`, which leaves a blank non-element gap under Save.
 * This route only: stop body scroll, lock the column, scroll inside `main`.
 */
export default function AttendanceEventDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const main = document.querySelector<HTMLElement>("main.bg-gray-100");
    const scrollCol = main?.parentElement;
    if (!main || !scrollCol) return;

    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      colOverflow: scrollCol.style.overflow,
      colMinHeight: scrollCol.style.minHeight,
      mainFlex: main.style.flex,
      mainOverflow: main.style.overflow,
      mainMinHeight: main.style.minHeight,
    };

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    scrollCol.style.overflow = "hidden";
    scrollCol.style.minHeight = "0";

    main.style.flex = "1 1 0%";
    main.style.minHeight = "0";
    main.style.overflowY = "auto";
    main.style.overflowX = "hidden";

    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      scrollCol.style.overflow = prev.colOverflow;
      scrollCol.style.minHeight = prev.colMinHeight;
      main.style.flex = prev.mainFlex;
      main.style.overflow = prev.mainOverflow;
      main.style.minHeight = prev.mainMinHeight;
    };
  }, []);

  return <>{children}</>;
}
