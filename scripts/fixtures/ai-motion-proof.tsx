import React, {useLayoutEffect, useRef} from 'react';
import {
  delayRender,
  continueRender,
  cancelRender,
  AbsoluteFill,
  Composition,
  registerRoot,
  useCurrentFrame,
} from 'remotion';
import {AiMechanismsFrame} from '../../src/samples/craft/AiMechanismsSample';
import {SAFE} from '../../src/theme/layout';
import {CAPTION_CONTRAST_MIN, COLORS, contrastRatio} from '../../src/theme/tokens';

// Diagnostic time compression. Keep the actual frames immediately around each event.
const frames = [
  0, 40, 68, 75, 80, 85, 90, 95, 96, 100, 116, 124, 140, 162, 180, 189, 190, 218, 278, 300, 410, 600, 688,
  750, 899, 900, 1050, 1200, 1350, 1500, 1657, 1658, 1770, 1800, 1977, 1995, 1996, 2099,
];

export function CheckCopy({frame, children}: {frame: number; children: React.ReactNode}) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const handle = delayRender('measure SVG after layout');
    let active = true;
    const measure = async () => {
      await document.fonts.ready;
      // Remotion may initially mount the composition before its viewport is sized.
      for (let i = 0; active && i < 120 && !box.current?.getBoundingClientRect().width; i++)
        await new Promise(requestAnimationFrame);
      if (!active) return;
      active = false;
      const root = box.current!;
      const screen = root.getBoundingClientRect();
      const scale = screen.width / 1080;
      const labels = Array.from(root.querySelectorAll('text'));
      if (!labels.length || !scale)
        throw Error('Missing drawing at ' + frame + ' labels=' + labels.length + ' scale=' + scale);
      for (const label of labels) {
        const r = label.getBoundingClientRect();
        const fill = label.getAttribute('fill')!;
        const bg =
          label.previousElementSibling?.tagName === 'rect'
            ? (label.previousElementSibling.getAttribute('fill') ?? COLORS.bg)
            : COLORS.bg;
        if (
          !r.width ||
          !r.height ||
          r.left < screen.left + SAFE.left * scale ||
          r.right > screen.right - SAFE.right * scale ||
          r.top < screen.top + SAFE.top * scale ||
          r.bottom > screen.bottom - SAFE.bottom * scale ||
          parseFloat(getComputedStyle(label).fontSize) < 32 ||
          !/^#[0-9a-f]{6}$/i.test(fill) ||
          contrastRatio(fill, bg) < CAPTION_CONTRAST_MIN
        )
          throw Error('Unsafe SVG text at ' + frame + ' “' + label.textContent + '” ' + JSON.stringify(r));
      }
      continueRender(handle);
    };
    measure().catch(cancelRender);
    return () => {
      if (active) continueRender(handle);
      active = false;
    };
  }, [frame]);
  return <AbsoluteFill ref={box}>{children}</AbsoluteFill>;
}

function Proof() {
  const frame = frames[useCurrentFrame()];
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const text = box.current!.textContent ?? '';
    if (frame < 190 && !text.includes('РЕЗОВ: ' + Number(frame >= 96) + ' ИЗ 2'))
      throw Error('Wrong initial cut count at ' + frame);
    if (frame >= 190 && frame < 300 && !text.includes('РЕЗОВ: 2 ИЗ 2'))
      throw Error('Missing final cut at ' + frame);
    if (frame >= 1500 && frame < 1800 && text.includes('ВЫБРАНО') !== frame >= 1658)
      throw Error('Selector result disagrees with lock at ' + frame);
    if (frame >= 1800 && text.includes('ЗАПОЛНЕН') !== frame >= 1996)
      throw Error('Return readout disagrees with seating at ' + frame);
  }, [frame]);
  return (
    <AbsoluteFill ref={box}>
      <CheckCopy frame={frame}>
        <AiMechanismsFrame frame={frame} />
      </CheckCopy>
    </AbsoluteFill>
  );
}

const Root = () => (
  <Composition
    id="AiMotionProof"
    component={Proof}
    durationInFrames={frames.length}
    width={1080}
    height={1920}
    fps={10}
  />
);
registerRoot(Root);
