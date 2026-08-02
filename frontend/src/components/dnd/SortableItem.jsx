import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// Thin wrapper around dnd-kit's useSortable so drag styling/behavior is
// defined once and reused everywhere a module/category list needs to be
// reorderable (sidebar, dashboard module grid, etc.). `children` is a
// render-prop that receives the drag handle props to attach to whatever
// element should act as the grab handle.
export default function SortableItem({ id, children, className = "" }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`dnd-sortable-item ${isDragging ? "dnd-dragging z-10" : ""} ${className}`}
    >
      {children({ attributes, listeners, isDragging })}
    </div>
  );
}
