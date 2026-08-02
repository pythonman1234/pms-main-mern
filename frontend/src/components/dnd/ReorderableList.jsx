import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
  rectSortingStrategy,
} from "@dnd-kit/sortable";

/**
 * Wraps a list of items in a dnd-kit DndContext + SortableContext, handling
 * the reorder-on-drop logic and calling `onReorder` with the new array so
 * the parent can optimistically update state and persist it (e.g. via
 * PUT /categories/reorder). Works for both vertical lists (sidebar) and
 * grids (dashboard module cards) via the `strategy` prop.
 *
 * Sensors include TouchSensor so this works on mobile, per the "mobile
 * responsive, modern drag interaction" requirement.
 */
export default function ReorderableList({
  items,
  getId,
  onReorder,
  strategy = "vertical",
  children,
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 6 },
    }),
  );

  function handleDragEnd(event) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((item) => getId(item) === active.id);
    const newIndex = items.findIndex((item) => getId(item) === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(items, oldIndex, newIndex);
    onReorder(reordered);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={items.map(getId)}
        strategy={strategy === "grid" ? rectSortingStrategy : verticalListSortingStrategy}
      >
        {children}
      </SortableContext>
    </DndContext>
  );
}
