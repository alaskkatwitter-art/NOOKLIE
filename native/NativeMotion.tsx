import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReduced(value);
    }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; listener.remove(); };
  }, []);
  return reduced;
}

export function MotionIn({ children, x = 0, y = 10, style }: React.PropsWithChildren<{x?:number;y?:number;style?:StyleProp<ViewStyle>}>) {
  const progress = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 230, easing: Easing.bezier(.22,.61,.36,1), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress,reduced]);
  return <Animated.View style={[style, {opacity:progress,transform:[
    {translateX:progress.interpolate({inputRange:[0,1],outputRange:[x,0]})},
    {translateY:progress.interpolate({inputRange:[0,1],outputRange:[y,0]})},
  ]}]}>{children}</Animated.View>;
}
