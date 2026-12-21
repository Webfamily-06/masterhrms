import React, { useMemo } from 'react';
import { StyleProp, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { showFloatingNotice } from '@/store/floating-dock-store';
import {
  type PeekSavedItem,
  usePeekGestureStore,
} from '@/store/peek-gesture-store';

interface PeekDraggableCardProps {
  item: Omit<PeekSavedItem, 'savedAt'>;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Wraps any Home/Workspace card so a short hold-and-drag (220ms) turns it into
 * a tilted white-framed floating ghost card for:
 * - #1 Drop to Save (drop onto the Saved tab to bookmark in place with zero route switch)
 * - #8 Split-Screen Drop (drag across the divider straight into the locked Inbox reply draft)
 */
export function PeekDraggableCard({ item, style, children }: PeekDraggableCardProps) {
  const startDragItem = usePeekGestureStore((s) => s.startDragItem);
  const updateDragPosition = usePeekGestureStore((s) => s.updateDragPosition);
  const finishDragItem = usePeekGestureStore((s) => s.finishDragItem);

  const dragGesture = useMemo(() => {
    return Gesture.Pan()
      .activateAfterLongPress(220)
      .runOnJS(true)
      .onStart((e) => {
        startDragItem({ ...item, savedAt: Date.now() }, e.absoluteX, e.absoluteY);
      })
      .onUpdate((e) => {
        updateDragPosition(e.absoluteX, e.absoluteY);
      })
      .onEnd(() => {
        const outcome = finishDragItem();
        if (outcome === 'saved') {
          showFloatingNotice({
            title: 'Saved in Place',
            message: `${item.title} bookmarked to Saved.`,
            tone: 'success',
          });
        } else if (outcome === 'split-attached') {
          showFloatingNotice({
            title: 'Attached to Split Draft',
            message: `${item.title} added to your Inbox reply.`,
            tone: 'info',
          });
        }
      })
      .onFinalize(() => {
        if (usePeekGestureStore.getState().dragSession) {
          finishDragItem();
        }
      });
  }, [finishDragItem, item, startDragItem, updateDragPosition]);

  return (
    <GestureDetector gesture={dragGesture}>
      <View style={style}>{children}</View>
    </GestureDetector>
  );
}
