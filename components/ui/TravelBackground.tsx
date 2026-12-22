"use client";

import { useEffect, useRef, useState } from "react";

export default function TravelBackground() {
  const sky = useRef<SVGSVGElement>(null);
  const [[width, height], setSize] = useState([1280, 800]);

  useEffect(() => {
    const node = sky.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize([width, height]);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Scale only the flight paths so the aircraft keep their proportions.
  const point = (x: number, y: number) => `${x * width / 1280} ${y * height / 800}`;
  const routes = [
    `M${point(-60, 440)} Q${point(120, 20)} ${point(480, 85)}`,
    `M${point(880, -40)} Q${point(1260, 60)} ${point(1360, 410)}`,
    `M${point(-20, 720)} Q${point(180, 520)} ${point(350, 850)}`,
    `M${point(840, 880)} Q${point(960, 520)} ${point(1370, 650)}`,
  ];

  return (
    <svg aria-hidden="true" className="fb-sky">
      <style>{`
        @media (max-width: 700px) {
          .fb-sky .fb-air-route:nth-of-type(2),
          .fb-sky .fb-air-route:nth-of-type(3) { display: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .fb-sky .fb-aircraft { display: none; }
        }
      `}</style>
      {routes.map((path, index) => {
        const dur = `${26 + index * 3}s`;
        const begin = `-${[6, 18, 30, 15][index]}s`;
        return (
          <g className="fb-air-route" key={index}>
            <path d={path} fill="none" stroke="currentColor" strokeDasharray="4 7" />
            <g className="fb-aircraft" opacity="0" fill="#723099">
              <polygon
                points="9,0 6,-1.3 2,-1.3 -3,-7 -4.5,-7 -2,-1.2 -6,-1 -8,-3 -9,-3 -8,0 -9,3 -8,3 -6,1 -2,1.2 -4.5,7 -3,7 2,1.3 6,1.3"
                transform={width <= 700 ? "scale(.68)" : undefined}
              />
              <animateMotion path={path} rotate="auto" dur={dur} begin={begin} repeatCount="indefinite" />
              <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.09;.72;.88;1"
                dur={dur} begin={begin} repeatCount="indefinite" />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
