import React, { useEffect, useRef } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import lottie, { AnimationItem } from 'lottie-web';
import type { AnimationObject } from 'lottie-react-native';

interface LottiePlayerProps {
  source: AnimationObject | Record<string, unknown>;
  style?: StyleProp<ViewStyle>;
  autoPlay?: boolean;
  loop?: boolean;
  speed?: number;
  active?: boolean;
}

export function LottiePlayer({
  source,
  style,
  autoPlay = true,
  loop = true,
  speed = 1,
  active = true,
}: LottiePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<AnimationItem | null>(null);
  const initialActiveRef = useRef(active);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !source) return;

    const anim = lottie.loadAnimation({
      container: el,
      renderer: 'canvas',
      loop,
      autoplay: autoPlay && initialActiveRef.current,
      animationData: source,
      rendererSettings: {
        preserveAspectRatio: 'xMidYMid meet',
        clearCanvas: true,
      },
    });
    anim.setSpeed(speed);
    animRef.current = anim;

    return () => {
      animRef.current = null;
      anim.destroy();
    };
  }, [source, autoPlay, loop, speed]);

  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (active && autoPlay) {
      anim.play();
    } else {
      anim.pause();
    }
  }, [active, autoPlay]);

  return (
    <View style={style}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
