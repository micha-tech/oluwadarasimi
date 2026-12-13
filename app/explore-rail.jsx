'use client';

import { Button } from 'antd';
import { useEffect, useRef, useState } from 'react';

export default function ExploreRail({ children }) {
  const track = useRef(null);
  const [edges, setEdges] = useState({ previous: false, next: false });

  function updateEdges() {
    const { clientWidth, scrollLeft, scrollWidth } = track.current;
    const previous = scrollLeft > 1;
    const next = scrollLeft + clientWidth < scrollWidth - 1;
    setEdges(current => current.previous === previous && current.next === next ? current : { previous, next });
  }

  useEffect(() => {
    const observer = new ResizeObserver(updateEdges);
    observer.observe(track.current);
    return () => observer.disconnect();
  }, []);

  function move(direction) {
    const [first, second] = track.current.querySelectorAll('li');
    const distance = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    track.current.scrollBy({ left: direction * distance });
  }

  return (
    <div className="home-explore-rail">
      {(edges.previous || edges.next) && (
        <div className="home-explore-controls">
          <Button shape="circle" aria-label="Scroll to previous feature" disabled={!edges.previous} onClick={() => move(-1)}>←</Button>
          <Button shape="circle" aria-label="Scroll to next feature" disabled={!edges.next} onClick={() => move(1)}>→</Button>
        </div>
      )}
      <div className="home-explore-track" ref={track} onScroll={updateEdges}>{children}</div>
    </div>
  );
}
