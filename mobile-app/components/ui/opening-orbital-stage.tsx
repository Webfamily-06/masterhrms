import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ResponsiveSvg } from '@/components/ui/responsive-svg';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Motion } from '@/theme/tokens';

interface OrbitNodeSpec {
  id: string;
  angleDeg: number;
  radius: number;
  size: number;
  delay: number;
  render: () => React.ReactNode;
}

function AvatarTop() {
  return (
    <View style={[styles.avatarBadge, { backgroundColor: '#FDE68A' }]}>
      <Svg viewBox="0 0 64 64" width="100%" height="100%">
        <Circle cx={32} cy={32} r={32} fill="#FEF3C7" />
        <Circle cx={32} cy={26} r={11} fill="#8D5524" />
        <Path d="M16 56 C16 42, 48 42, 48 56 Z" fill="#0D6EFD" />
        <Path d="M21 23 C21 13, 43 13, 43 23 C43 18, 21 18, 21 23 Z" fill="#1E293B" />
        <Circle cx={28} cy={26} r={1.5} fill="#1E293B" />
        <Circle cx={36} cy={26} r={1.5} fill="#1E293B" />
        <Path d="M29 31 Q32 34 35 31" stroke="#1E293B" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function AvatarMidRight() {
  return (
    <View style={[styles.avatarBadge, { backgroundColor: '#DBEAFE' }]}>
      <Svg viewBox="0 0 64 64" width="100%" height="100%">
        <Circle cx={32} cy={32} r={32} fill="#E0F2FE" />
        <Circle cx={32} cy={26} r={11} fill="#F1C27D" />
        <Path d="M15 56 C15 41, 49 41, 49 56 Z" fill="#7C3AED" />
        <Path d="M20 24 C20 12, 44 12, 44 24 C40 18, 24 18, 20 24 Z" fill="#334155" />
        <Rect x={22} y={22} width={20} height={5} rx={2.5} fill="#0D6EFD" fillOpacity={0.22} />
        <Circle cx={28} cy={26.5} r={1.5} fill="#0F172A" />
        <Circle cx={36} cy={26.5} r={1.5} fill="#0F172A" />
        <Path d="M28.5 31.5 Q32 34.5 35.5 31.5" stroke="#0F172A" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function AvatarBottomLeft() {
  return (
    <View style={[styles.avatarBadge, { backgroundColor: '#E0E7FF' }]}>
      <Svg viewBox="0 0 64 64" width="100%" height="100%">
        <Circle cx={32} cy={32} r={32} fill="#EEF2FF" />
        <Circle cx={32} cy={27} r={11} fill="#FFDBAC" />
        <Path d="M16 56 C16 42, 48 42, 48 56 Z" fill="#0F172A" />
        <Path d="M19 25 C19 12, 45 12, 45 25 C45 20, 19 20, 19 25 Z" fill="#0F172A" />
        <Circle cx={28} cy={27} r={1.5} fill="#0F172A" />
        <Circle cx={36} cy={27} r={1.5} fill="#0F172A" />
        <Path d="M29 32 Q32 34.5 35 32" stroke="#0F172A" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function ColorfulLeaveIcon() {
  return (
    <Svg viewBox="0 0 68 68" width={54} height={54}>
      <Defs>
        <LinearGradient id="leaveBg" x1="8" y1="8" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#38BDF8" />
          <Stop offset="55%" stopColor="#0D9488" />
          <Stop offset="100%" stopColor="#10B981" />
        </LinearGradient>
        <LinearGradient id="sunGrad" x1="16" y1="14" x2="34" y2="32" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FDE047" />
          <Stop offset="100%" stopColor="#FF6B00" />
        </LinearGradient>
      </Defs>
      <Rect x={8} y={8} width={52} height={52} rx={16} fill="url(#leaveBg)" />
      <Circle cx={25} cy={24} r={8} fill="url(#sunGrad)" />
      <Path
        d="M12 52 Q34 40 56 50 L56 52 C56 56.4 52.4 60 48 60 L20 60 C15.6 60 12 56.4 12 52 Z"
        fill="#FBBF24"
      />
      <Path d="M38 48 Q40 34 36 24" stroke="#92400E" strokeWidth={3.6} strokeLinecap="round" fill="none" />
      <Path d="M36 24 Q24 20 20 28 Q28 28 36 24 Z" fill="#ECFDF5" />
      <Path d="M36 24 Q33 13 43 14 Q41 21 36 24 Z" fill="#FEF08A" />
      <Path d="M36 24 Q48 18 52 27 Q43 28 36 24 Z" fill="#A7F3D0" />
      <Path d="M36 24 Q46 28 48 36 Q40 31 36 24 Z" fill="#6EE7B7" />
    </Svg>
  );
}

function ColorfulCalendarIcon() {
  return (
    <Svg viewBox="0 0 68 68" width={54} height={54}>
      <Defs>
        <LinearGradient id="calRainbow" x1="8" y1="12" x2="60" y2="28" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FF6B00" />
          <Stop offset="50%" stopColor="#EC4899" />
          <Stop offset="100%" stopColor="#7C3AED" />
        </LinearGradient>
      </Defs>
      <Rect x={8} y={13} width={52} height={47} rx={14} fill="#F8FAFC" stroke="#E2E8F0" strokeWidth={1.5} />
      <Path
        d="M8 26 C8 18.8 13.8 13 21 13 L47 13 C54.2 13 60 18.8 60 26 L60 28 L8 28 Z"
        fill="url(#calRainbow)"
      />
      <Rect x={19} y={7} width={5.5} height={11} rx={2.75} fill="#0D6EFD" />
      <Rect x={43.5} y={7} width={5.5} height={11} rx={2.75} fill="#FF6B00" />
      <Rect x={17} y={34} width={8} height={8} rx={2.5} fill="#0D6EFD" />
      <Rect x={30} y={34} width={8} height={8} rx={2.5} fill="#10B981" />
      <Rect x={43} y={34} width={8} height={8} rx={2.5} fill="#F59E0B" />
      <Rect x={17} y={46} width={8} height={8} rx={2.5} fill="#7C3AED" />
      <Rect x={30} y={46} width={8} height={8} rx={2.5} fill="#FF6B00" />
      <Rect x={43} y={46} width={8} height={8} rx={2.5} fill="#E2E8F0" />
    </Svg>
  );
}

function ClockIcon() {
  return (
    <Svg viewBox="0 0 64 64" width={50} height={50}>
      <Defs>
        <LinearGradient id="clkRing" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#0D6EFD" />
          <Stop offset="50%" stopColor="#7C3AED" />
          <Stop offset="100%" stopColor="#EC4899" />
        </LinearGradient>
      </Defs>
      <Circle cx={32} cy={32} r={24} fill="url(#clkRing)" />
      <Circle cx={32} cy={32} r={18} fill="#F8FAFC" />
      <Line x1={32} y1={32} x2={32} y2={21} stroke="#0F172A" strokeWidth={3.2} strokeLinecap="round" />
      <Line x1={32} y1={32} x2={41} y2={35} stroke="#FF6B00" strokeWidth={3} strokeLinecap="round" />
      <Circle cx={32} cy={32} r={2.8} fill="#0D6EFD" />
    </Svg>
  );
}

function WalletIcon() {
  return (
    <Svg viewBox="0 0 64 64" width={48} height={48}>
      <Defs>
        <LinearGradient id="walGrad" x1="6" y1="14" x2="58" y2="52" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#60A5FA" />
          <Stop offset="100%" stopColor="#2563EB" />
        </LinearGradient>
      </Defs>
      <Rect x={8} y={16} width={48} height={34} rx={10} fill="url(#walGrad)" />
      <Rect x={34} y={27} width={24} height={12} rx={6} fill="#DBEAFE" />
      <Circle cx={42} cy={33} r={3} fill="#0D6EFD" />
    </Svg>
  );
}

function TaskCheckIcon() {
  return (
    <Svg viewBox="0 0 64 64" width={46} height={46}>
      <Defs>
        <LinearGradient id="chkGrad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#34D399" />
          <Stop offset="100%" stopColor="#059669" />
        </LinearGradient>
      </Defs>
      <Circle cx={32} cy={32} r={24} fill="url(#chkGrad)" />
      <Path
        d="M22 32.5 L29 39.5 L43 24.5"
        stroke="#FFFFFF"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

function KudosConeIcon() {
  return (
    <Svg viewBox="0 0 64 64" width={48} height={48}>
      <Defs>
        <LinearGradient id="coneGrad" x1="10" y1="14" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FB923C" />
          <Stop offset="55%" stopColor="#FF6B00" />
          <Stop offset="100%" stopColor="#7C3AED" />
        </LinearGradient>
      </Defs>
      <Path d="M18 14 L52 38 L22 52 Z" fill="url(#coneGrad)" stroke="#FFFFFF" strokeWidth={1.5} strokeLinejoin="round" />
      <Circle cx={48} cy={18} r={4} fill="#FF6B00" />
      <Circle cx={54} cy={27} r={3} fill="#0D6EFD" />
      <Circle cx={38} cy={12} r={3} fill="#10B981" />
    </Svg>
  );
}

function GlobeIcon() {
  return (
    <Svg viewBox="0 0 64 64" width={48} height={48}>
      <Defs>
        <LinearGradient id="glbGrad" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#A78BFA" />
          <Stop offset="55%" stopColor="#7C3AED" />
          <Stop offset="100%" stopColor="#0D6EFD" />
        </LinearGradient>
      </Defs>
      <Circle cx={32} cy={32} r={22} fill="url(#glbGrad)" />
      <Ellipse cx={32} cy={32} rx={10} ry={22} fill="none" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={2} />
      <Line x1={10} y1={32} x2={54} y2={32} stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={2} />
      <Path d="M14 21 Q32 25 50 21" fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.8} />
      <Path d="M14 43 Q32 39 50 43" fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.8} />
    </Svg>
  );
}

function OrbitNode({
  spec,
  orbitDeg,
}: {
  spec: OrbitNodeSpec;
  orbitDeg: SharedValue<number>;
}) {
  const entrance = useSharedValue(0);

  useEffect(() => {
    entrance.set(withDelay(spec.delay, withSpring(1, Motion.springBounce)));
  }, [entrance, spec.delay]);

  const rad = (spec.angleDeg * Math.PI) / 180;
  const x = Math.cos(rad) * spec.radius;
  const y = Math.sin(rad) * spec.radius;

  const animStyle = useAnimatedStyle(() => {
    const p = entrance.get();
    return {
      opacity: p,
      transform: [
        { translateX: x * p },
        { translateY: y * p },
        { rotate: `${-orbitDeg.get()}deg` },
        { scale: 0.4 + 0.6 * p },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.nodeWrap,
        {
          width: spec.size,
          height: spec.size,
          marginLeft: -spec.size / 2,
          marginTop: -spec.size / 2,
        },
        animStyle,
      ]}
    >
      {spec.render()}
    </Animated.View>
  );
}

interface OpeningOrbitalStageProps {
  availableWidth?: number;
  availableHeight?: number;
}

const BASE_STAGE_WIDTH = 390;
const BASE_STAGE_HEIGHT = 440;

export function OpeningOrbitalStage({
  availableWidth,
  availableHeight,
}: OpeningOrbitalStageProps = {}) {
  const theme = useAppTheme();
  const isDark = theme.mode === 'dark';
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const boxW = availableWidth && availableWidth > 0 ? availableWidth : winWidth;
  const boxH = availableHeight && availableHeight > 0 ? availableHeight : Math.max(320, winHeight - 280);
  const rawScale = Math.min(boxW / BASE_STAGE_WIDTH, boxH / BASE_STAGE_HEIGHT);
  const stageScale = Math.max(0.76, Math.min(1.38, rawScale));

  const logoScale = useSharedValue(0.92);
  const ringScale = useSharedValue(0.88);
  const orbitDeg = useSharedValue(0);

  useEffect(() => {
    logoScale.set(withSpring(1, Motion.springSettle));
    ringScale.set(withSpring(1, Motion.springSettle));
    orbitDeg.set(
      withDelay(
        180,
        withRepeat(withTiming(360, { duration: 42000, easing: Easing.linear }), -1, false)
      )
    );
  }, [logoScale, orbitDeg, ringScale]);

  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.get() }],
  }));

  const ringsStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.get() }],
  }));

  const orbitLayerStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${orbitDeg.get()}deg` }],
  }));

  const nodes: OrbitNodeSpec[] = [
    { id: 'av-top', angleDeg: -108, radius: 176, size: 44, delay: 80, render: () => <AvatarTop /> },
    { id: 'leave-tr', angleDeg: -48, radius: 176, size: 54, delay: 115, render: () => <ColorfulLeaveIcon /> },
    { id: 'clock-ml', angleDeg: -162, radius: 128, size: 50, delay: 150, render: () => <ClockIcon /> },
    { id: 'wallet-fl', angleDeg: 196, radius: 184, size: 48, delay: 185, render: () => <WalletIcon /> },
    { id: 'av-mr', angleDeg: -18, radius: 128, size: 48, delay: 220, render: () => <AvatarMidRight /> },
    { id: 'check-fr', angleDeg: -12, radius: 184, size: 46, delay: 255, render: () => <TaskCheckIcon /> },
    { id: 'kudos-rl', angleDeg: 22, radius: 170, size: 48, delay: 290, render: () => <KudosConeIcon /> },
    { id: 'av-bl', angleDeg: 152, radius: 142, size: 48, delay: 325, render: () => <AvatarBottomLeft /> },
    { id: 'globe-bc', angleDeg: 112, radius: 172, size: 48, delay: 360, render: () => <GlobeIcon /> },
    { id: 'cal-br', angleDeg: 58, radius: 162, size: 54, delay: 395, render: () => <ColorfulCalendarIcon /> },
  ];

  const ringStroke1 = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.065)';
  const ringStroke2 = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.06)';
  const ringStroke3 = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.05)';

  return (
    <View style={styles.fullFitWrap}>
      {/* Edge-to-edge Dual-Color Aura filling full stage width & height */}
      <ResponsiveSvg
        pointerEvents="none"
        height="fill"
        viewBox="0 0 390 470"
        preserveAspectRatio="none"
      >
        <Defs>
          <RadialGradient id="auraBlue" cx="22%" cy="42%" r="58%">
            <Stop offset="0%" stopColor="#0D6EFD" stopOpacity={isDark ? 0.22 : 0.14} />
            <Stop offset="50%" stopColor="#7C3AED" stopOpacity={isDark ? 0.11 : 0.07} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="auraOrange" cx="82%" cy="44%" r="56%">
            <Stop offset="0%" stopColor="#FF6B00" stopOpacity={isDark ? 0.22 : 0.14} />
            <Stop offset="55%" stopColor="#FF6B00" stopOpacity={isDark ? 0.08 : 0.05} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={390} height={470} fill="url(#auraBlue)" />
        <Rect x={0} y={0} width={390} height={470} fill="url(#auraOrange)" />
      </ResponsiveSvg>

      <View style={[styles.stage, { transform: [{ scale: stageScale }] }]}>
        {/* Concentric Thin Rings */}
        <Animated.View style={[styles.ringsWrap, ringsStyle]} pointerEvents="none">
          <View style={[styles.ring, styles.ring3, { borderColor: ringStroke3 }]} />
          <View style={[styles.ring, styles.ring2, { borderColor: ringStroke2 }]} />
          <View style={[styles.ring, styles.ring1, { borderColor: ringStroke1 }]} />
        </Animated.View>

        {/* Orbiting Nodes */}
        <Animated.View
          style={[styles.orbitLayer, orbitLayerStyle]}
          pointerEvents="none"
          renderToHardwareTextureAndroid
          shouldRasterizeIOS
        >
          {nodes.map((spec) => (
            <OrbitNode key={spec.id} spec={spec} orbitDeg={orbitDeg} />
          ))}
        </Animated.View>

        {/* Clear, Unobstructed Center Logo */}
        <Animated.View style={[styles.centerLogo, logoStyle]}>
          <BrandLogo size={166} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fullFitWrap: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    width: BASE_STAGE_WIDTH,
    height: BASE_STAGE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  ringsWrap: {
    position: 'absolute',
    width: 404,
    height: 404,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1.2,
  },
  ring1: {
    width: 170,
    height: 170,
    borderColor: 'rgba(15, 23, 42, 0.065)',
  },
  ring2: {
    width: 266,
    height: 266,
    borderColor: 'rgba(15, 23, 42, 0.06)',
  },
  ring3: {
    width: 372,
    height: 372,
    borderColor: 'rgba(15, 23, 42, 0.05)',
  },
  orbitLayer: {
    position: 'absolute',
    width: 390,
    height: 460,
  },
  nodeWrap: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLogo: {
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBadge: {
    width: 46,
    height: 46,
    borderRadius: 999,
    padding: 2.5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
  },
});
