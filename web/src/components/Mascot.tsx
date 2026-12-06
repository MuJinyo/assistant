import { useEffect, useId, useRef, useState, type CSSProperties, type Ref } from "react";

type Entrance = "walk" | "wave";
type IdleAction = Entrance | "play";
type MascotAction = IdleAction | "work";

interface MascotProps {
  active: boolean;
  className: string;
  entrance?: Entrance;
  size: number;
  working?: boolean;
}

const assets = import.meta.env.BASE_URL;
const motionMedia = "(prefers-reduced-motion: no-preference)";
const idleDurations = { walk: 1600, wave: 1440, play: 1900, rest: 4000 };
const animationFiles = new Map<MascotAction, Promise<Blob>>();

function gazeMatrix(x: number, y: number) {
  return `0 0 ${-x} 0 0.5  0 0 ${-y} 0 0.5  0 0 0 0 0.5  0 0 0 0 1`;
}

function MascotMotionFilter({
  id,
  gaze,
  reaction,
}: {
  id: string;
  gaze: Ref<SVGFEColorMatrixElement>;
  reaction: Ref<SVGAnimationElement>;
}) {
  return (
    <svg aria-hidden="true" className="mascot-filters" height="0" width="0">
      <defs>
        {/* 将位移裁切在图像边界内，避免透明边缘采样到图形内部。 */}
        <filter
          id={id}
          colorInterpolationFilters="sRGB"
          height="100%"
          primitiveUnits="objectBoundingBox"
          width="100%"
          x="0"
          y="0"
        >
          {/* 位移图只推移耳尖和尾尖的像素，靠近身子的区域逐渐回到原位。 */}
          <feImage
            height="1"
            href={`${assets}rimi-motion/ears-field.png`}
            preserveAspectRatio="none"
            result="ears"
            width="1"
            x="0"
            y="0"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="ears"
            result="ears-moving"
            scale="0"
            xChannelSelector="R"
            yChannelSelector="G"
          >
            <animate
              attributeName="scale"
              dur="2.3s"
              repeatCount="indefinite"
              values="0;0.047;0;-0.038;0"
            />
            <animate
              additive="sum"
              attributeName="scale"
              begin="indefinite"
              dur="420ms"
              keyTimes="0;0.24;0.58;1"
              ref={reaction}
              values="0;0.09;-0.028;0"
            />
          </feDisplacementMap>
          <feImage
            height="1"
            href={`${assets}rimi-motion/tail-field.png`}
            preserveAspectRatio="none"
            result="tail"
            width="1"
            x="0"
            y="0"
          />
          <feDisplacementMap
            in="ears-moving"
            in2="tail"
            scale="0"
            xChannelSelector="R"
            yChannelSelector="G"
          >
            <animate
              attributeName="scale"
              dur="1.8s"
              repeatCount="indefinite"
              values="0;-0.09;0;0.09;0"
            />
          </feDisplacementMap>
        </filter>
        <filter
          id={`${id}-gaze`}
          colorInterpolationFilters="sRGB"
          height="100%"
          primitiveUnits="objectBoundingBox"
          width="100%"
          x="0"
          y="0"
        >
          <feImage
            height="1"
            href={`${assets}rimi-motion/eyes-field.png`}
            preserveAspectRatio="none"
            result="eye-region"
            width="1"
            x="0"
            y="0"
          />
          {/* 蓝通道标出眼睛周围，颜色矩阵分别控制水平和竖直位移。 */}
          <feColorMatrix
            in="eye-region"
            ref={gaze}
            result="gaze-offset"
            type="matrix"
            values={gazeMatrix(0, 0)}
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="gaze-offset"
            scale="0.078"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

function loadAnimation(action: MascotAction) {
  let animation = animationFiles.get(action);
  if (!animation) {
    animation = fetch(`${assets}rimi-motion/${action}.webp`)
      .then((response) => {
        if (!response.ok) throw new Error("无法加载角色动作。");
        return response.blob();
      })
      .catch((error) => {
        animationFiles.delete(action);
        throw error;
      });
    animationFiles.set(action, animation);
  }
  return animation;
}

function MascotImage({ action, size }: { action?: MascotAction; size: number }) {
  const [animationUrl, setAnimationUrl] = useState("");

  useEffect(() => {
    if (!action) return;

    const preference = window.matchMedia(motionMedia);
    let disposed = false;
    let playbackUrl = "";

    const loadPlayback = () => {
      if (!preference.matches) return;
      void loadAnimation(action).then(
        (file) => {
          if (disposed || playbackUrl || !preference.matches) return;
          // 同一个缓存文件可以重复使用，每次动作使用独立的播放地址从头开始。
          playbackUrl = URL.createObjectURL(file);
          setAnimationUrl(playbackUrl);
        },
        () => {
          // 加载失败时继续显示静态角色。
        },
      );
    };

    loadPlayback();
    preference.addEventListener("change", loadPlayback);
    return () => {
      disposed = true;
      preference.removeEventListener("change", loadPlayback);
      if (playbackUrl) URL.revokeObjectURL(playbackUrl);
    };
  }, [action]);

  return (
    <picture className="mascot-image" data-action={animationUrl ? action : undefined}>
      <source media={motionMedia} srcSet={animationUrl || `${assets}rimi-motion/rest.webp`} />
      <img alt="" height={size} src={`${assets}rimi.webp`} width={size} />
    </picture>
  );
}

function AnimatedMascot({
  entrance,
  size,
  working,
}: Pick<MascotProps, "entrance" | "size" | "working">) {
  const [idleAction, setIdleAction] = useState<IdleAction | undefined>(entrance);

  useEffect(() => {
    if (working) {
      setIdleAction(undefined);
      return;
    }

    const preference = window.matchMedia(motionMedia);
    let disposed = false;
    let timer: number | undefined;

    const schedule = () => {
      if (disposed || !preference.matches) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => setIdleAction(idleAction ? undefined : "play"),
        idleDurations[idleAction ?? "rest"],
      );
    };

    const updateSchedule = () => {
      window.clearTimeout(timer);
      if (!preference.matches) return;
      if (idleAction) void loadAnimation(idleAction).then(schedule, schedule);
      else schedule();
    };

    updateSchedule();
    preference.addEventListener("change", updateSchedule);
    return () => {
      disposed = true;
      preference.removeEventListener("change", updateSchedule);
      window.clearTimeout(timer);
    };
  }, [idleAction, working]);

  const action = working ? "work" : idleAction;
  return <MascotImage key={action} action={action} size={size} />;
}

export function Mascot({ active, className, entrance, size, working }: MascotProps) {
  const anchor = useRef<HTMLSpanElement>(null);
  const gaze = useRef<SVGFEColorMatrixElement>(null);
  const reaction = useRef<SVGAnimationElement>(null);
  const filterId = useId();

  useEffect(() => {
    const mascot = anchor.current;
    const animation = reaction.current;
    const eyeOffsets = gaze.current;
    if (!active || !mascot || !animation || !eyeOffsets) return;

    const preference = window.matchMedia(motionMedia);
    let pointerIsNear = false;
    let timer: number | undefined;
    let lastReaction = -Infinity;
    let frame = 0;
    let x = 0;
    let y = 0;
    let targetX = 0;
    let targetY = 0;

    const clearProximity = () => {
      pointerIsNear = false;
      window.clearTimeout(timer);
    };

    const updateGaze = () => {
      const dx = targetX - x;
      const dy = targetY - y;
      if (Math.abs(dx) < 0.002 && Math.abs(dy) < 0.002) {
        x = targetX;
        y = targetY;
        frame = 0;
      } else {
        x += dx * 0.19;
        y += dy * 0.19;
        frame = window.requestAnimationFrame(updateGaze);
      }
      eyeOffsets.setAttribute("values", gazeMatrix(x, y));
    };

    const lookAt = (horizontal: number, vertical: number) => {
      targetX = horizontal;
      targetY = vertical;
      if (!frame) frame = window.requestAnimationFrame(updateGaze);
    };

    const reset = () => {
      clearProximity();
      if (preference.matches) lookAt(0, 0);
    };

    const resetForPreference = () => {
      clearProximity();
      window.cancelAnimationFrame(frame);
      frame = 0;
      x = y = targetX = targetY = 0;
      eyeOffsets.setAttribute("values", gazeMatrix(0, 0));
    };

    const noticePointer = ({ clientX, clientY, pointerType }: PointerEvent) => {
      if (pointerType !== "mouse" || !preference.matches) return;

      const margin = 12;
      const { left, right, top, bottom } = mascot.getBoundingClientRect();
      const vertical = Math.tanh((clientY - (top + bottom) / 2) / 140);
      lookAt(
        Math.tanh((clientX - (left + right) / 2) / 158) * 0.34,
        vertical * (vertical < 0 ? 0.17 : 0.22),
      );
      const isNear =
        clientX >= left - margin &&
        clientX <= right + margin &&
        clientY >= top - margin &&
        clientY <= bottom + margin;
      if (!isNear) {
        clearProximity();
        return;
      }
      if (pointerIsNear) return;

      pointerIsNear = true;
      timer = window.setTimeout(() => {
        const now = performance.now();
        if (!preference.matches || now - lastReaction < 1200) return;
        animation.beginElement?.();
        lastReaction = now;
      }, 125);
    };

    window.addEventListener("pointermove", noticePointer, { passive: true });
    window.addEventListener("blur", reset);
    document.documentElement.addEventListener("pointerleave", reset);
    preference.addEventListener("change", resetForPreference);
    return () => {
      window.removeEventListener("pointermove", noticePointer);
      window.removeEventListener("blur", reset);
      document.documentElement.removeEventListener("pointerleave", reset);
      preference.removeEventListener("change", resetForPreference);
      resetForPreference();
    };
  }, [active]);

  return (
    <span
      aria-hidden="true"
      className={`mascot ${className}`}
      data-tracks-gaze={active || undefined}
      ref={anchor}
      style={
        {
          "--mascot-filter": `url("#${filterId}")`,
          "--mascot-gaze-filter": `url("#${filterId}-gaze")`,
        } as CSSProperties
      }
    >
      <MascotMotionFilter gaze={gaze} id={filterId} reaction={reaction} />
      {active ? (
        <AnimatedMascot entrance={entrance} size={size} working={working} />
      ) : (
        <MascotImage size={size} />
      )}
    </span>
  );
}
