import React, { Component, type ComponentType } from 'react';
import { Platform } from 'react-native';
import Animated from 'react-native-reanimated';

/**
 * CamelCase react-native-svg props that correspond to hyphenated DOM SVG attributes
 * when updating SVG elements via `setAttribute` on React Native Web.
 */
const SVG_ATTR_MAP: Record<string, string> = {
  strokeWidth: 'stroke-width',
  strokeDashoffset: 'stroke-dashoffset',
  strokeDasharray: 'stroke-dasharray',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeMiterlimit: 'stroke-miterlimit',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
  fillRule: 'fill-rule',
  clipRule: 'clip-rule',
  clipPath: 'clip-path',
  stopColor: 'stop-color',
  stopOpacity: 'stop-opacity',
  fontSize: 'font-size',
  fontFamily: 'font-family',
  fontWeight: 'font-weight',
  textAnchor: 'text-anchor',
};

function formatSvgTransform(transform: unknown): string | undefined {
  if (typeof transform === 'string') return transform;
  if (!Array.isArray(transform)) return undefined;

  const extraParts: string[] = [];
  let tx: number | undefined;
  let ty: number | undefined;
  let sx: number | undefined;
  let sy: number | undefined;

  for (const item of transform) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    if (typeof entry.translateX === 'number') tx = entry.translateX;
    if (typeof entry.translateY === 'number') ty = entry.translateY;
    if (typeof entry.scale === 'number') {
      sx = entry.scale;
      sy = entry.scale;
    }
    if (typeof entry.scaleX === 'number') sx = entry.scaleX;
    if (typeof entry.scaleY === 'number') sy = entry.scaleY;
    if (entry.rotate !== undefined) {
      const deg = Number(String(entry.rotate).replace(/deg$/i, ''));
      if (Number.isFinite(deg)) extraParts.push(`rotate(${deg})`);
    }
    if (typeof entry.skewX === 'number' || typeof entry.skewX === 'string') {
      extraParts.push(`skewX(${String(entry.skewX).replace(/deg$/i, '')})`);
    }
    if (typeof entry.skewY === 'number' || typeof entry.skewY === 'string') {
      extraParts.push(`skewY(${String(entry.skewY).replace(/deg$/i, '')})`);
    }
  }

  const ordered: string[] = [];
  if (tx !== undefined || ty !== undefined) {
    ordered.push(`translate(${tx ?? 0}, ${ty ?? 0})`);
  }
  if (sx !== undefined || sy !== undefined) {
    ordered.push(`scale(${sx ?? 1}, ${sy ?? 1})`);
  }
  ordered.push(...extraParts);
  return ordered.length > 0 ? ordered.join(' ') : undefined;
}

/**
 * Wraps `react-native-svg` primitives for `Animated.createAnimatedComponent`.
 * On native iOS/Android this returns `Animated.createAnimatedComponent` directly;
 * on Web (`react-native-svg@9.12.0` + `react-native-reanimated@4.x`) it bridges
 * `setNativeProps`, `elementRef`, and RN array transforms to the underlying SVG DOM node
 * so Reanimated never falls through to `component._touchableNode.setAttribute(...)`.
 */
export function createAnimatedSvgComponent<P extends object>(
  WrappedComponent: ComponentType<P>
) {
  if (Platform.OS !== 'web') {
    return Animated.createAnimatedComponent(WrappedComponent);
  }

  const primitiveName =
    (WrappedComponent as { displayName?: string; name?: string }).displayName ||
    WrappedComponent.name ||
    'SvgPrimitive';

  class WebSvgAnimatedAdapter extends Component<P & { forwardedRef?: unknown; transform?: unknown }> {
    static displayName = primitiveName;
    elementRef: { current: SVGElement | null } = { current: null };

    private assignDomRef = (node: SVGElement | null) => {
      this.elementRef.current = node;
      const incoming = this.props.forwardedRef;
      if (typeof incoming === 'function') {
        incoming(node);
      } else if (incoming && typeof incoming === 'object' && 'current' in incoming) {
        (incoming as { current: SVGElement | null }).current = node;
      }
    };

    setNativeProps(nativeProps: Record<string, unknown> | null | undefined) {
      const el = this.elementRef.current;
      if (!el || !nativeProps || typeof el.setAttribute !== 'function') return;

      const styleObj =
        nativeProps.style && typeof nativeProps.style === 'object'
          ? (nativeProps.style as Record<string, unknown>)
          : null;

      // js-reanimated calls setNativeProps(newProps) followed by setNativeProps({ style: currentStyle }).
      const propsToApply =
        styleObj && Object.keys(nativeProps).length === 1
          ? styleObj
          : { ...(styleObj ?? {}), ...nativeProps };

      for (const [key, value] of Object.entries(propsToApply)) {
        if (key === 'style' || value === undefined || value === null || typeof value === 'function') {
          continue;
        }
        if (key === 'transform') {
          const tf = formatSvgTransform(value);
          if (tf !== undefined) el.setAttribute('transform', tf);
          continue;
        }
        const attrName = SVG_ATTR_MAP[key] ?? key;
        el.setAttribute(attrName, String(value));
      }
    }

    render() {
      const { forwardedRef: _ignored, transform, ...rest } = this.props as Record<string, unknown>;
      const nextProps: Record<string, unknown> = {
        ...rest,
        forwardedRef: this.assignDomRef,
      };
      if (transform !== undefined) {
        const tf = formatSvgTransform(transform);
        if (tf !== undefined) nextProps.transform = tf;
      }
      return React.createElement(WrappedComponent as ComponentType<Record<string, unknown>>, nextProps);
    }
  }

  return Animated.createAnimatedComponent(
    WebSvgAnimatedAdapter as unknown as ComponentType<P>
  );
}
