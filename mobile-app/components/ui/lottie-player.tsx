import React, { useEffect, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import LottieView, { LottieViewProps } from 'lottie-react-native';

interface LottiePlayerProps {
  source: LottieViewProps['source'];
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
  const ref = useRef<LottieView>(null);

  useEffect(() => {
    if (!ref.current) return;
    if (active && autoPlay) {
      ref.current.play();
    } else {
      ref.current.pause();
    }
  }, [active, autoPlay]);

  return (
    <LottieView
      ref={ref}
      source={source}
      style={style}
      autoPlay={autoPlay && active}
      loop={loop}
      speed={speed}
      resizeMode="contain"
      renderMode="AUTOMATIC"
      cacheComposition
    />
  );
}
