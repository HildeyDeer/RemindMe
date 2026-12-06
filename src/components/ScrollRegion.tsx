import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from "react";

interface ScrollRegionProps {
  children: ReactNode;
  className?: string;
}

export function ScrollRegion({ children, className = "" }: ScrollRegionProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [topFade, setTopFade] = useState(false);
  const [bottomFade, setBottomFade] = useState(false);

  useEffect(() => {
    const frame = frameRef.current;
    const scroller = scrollRef.current;
    if (!frame || !scroller) {
      return;
    }

    let animationFrame = 0;

    const update = () => {
      animationFrame = 0;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const top = scroller.scrollTop > 2;
      const bottom = scroller.scrollTop < maxScroll - 2;

      setTopFade((current) => (current === top ? current : top));
      setBottomFade((current) => (current === bottom ? current : bottom));
      frame.dataset.top = String(top);
      frame.dataset.bottom = String(bottom);
    };

    const schedule = () => {
      if (animationFrame === 0) {
        animationFrame = window.requestAnimationFrame(update);
      }
    };

    const resizeObserver = new ResizeObserver(schedule);
    const mutationObserver = new MutationObserver(schedule);

    resizeObserver.observe(scroller);
    mutationObserver.observe(scroller, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true
    });

    scroller.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();

    return () => {
      if (animationFrame !== 0) {
        window.cancelAnimationFrame(animationFrame);
      }
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, []);

  const style = {
    "--fade-top": topFade ? "24px" : "0px",
    "--fade-bottom": bottomFade ? "24px" : "0px"
  } as CSSProperties;

  return (
    <div
      ref={frameRef}
      className="scroll-frame"
      data-top={topFade}
      data-bottom={bottomFade}
    >
      <div ref={scrollRef} className={`scroll-region ${className}`} style={style}>
        {children}
      </div>
    </div>
  );
}
