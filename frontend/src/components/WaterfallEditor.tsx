import { useState } from 'react'
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  arrayMove,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface Provider {
  name: string
  category: string
  credit_cost_per_lookup: number
  avg_hit_rate: number
  is_active: boolean
}

const CATEGORY_STYLE: Record<string, { bg: string; color: string }> = {
  email:   { bg: '#EDE9FF', color: '#6C5CE7' },
  phone:   { bg: '#FFF0EB', color: '#FF6B35' },
  person:  { bg: '#E0FDF4', color: '#00A37A' },
  company: { bg: '#FDE8F4', color: '#D63384' },
}

function calcWaterfallCost(providers: Provider[]): number {
  let cost = 0
  let missRate = 1
  for (const p of providers) {
    cost += missRate * p.credit_cost_per_lookup
    missRate *= (1 - p.avg_hit_rate)
  }
  return cost
}

function SortableItem({ provider, index }: { provider: Provider; index: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: provider.name })

  const catStyle = CATEGORY_STYLE[provider.category] ?? { bg: '#F0F0F0', color: '#555' }
  const hitColor =
    provider.avg_hit_rate >= 0.8 ? '#00D2A0' :
    provider.avg_hit_rate >= 0.5 ? '#FFB800' : '#FF4757'

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        boxShadow: isDragging
          ? '0 8px 24px rgba(108,92,231,0.2)'
          : '0 1px 4px rgba(108,92,231,0.08)',
      }}
      className="flex items-center gap-3 p-3 bg-white rounded-xl border"
      aria-label={`Provider ${index + 1}: ${provider.name}`}
    >
      {/* Position */}
      <span
        className="flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shrink-0"
        style={{ backgroundColor: '#EDE9FF', color: '#6C5CE7' }}
      >
        {index + 1}
      </span>

      {/* Drag handle */}
      <button
        {...listeners}
        {...attributes}
        className="cursor-grab active:cursor-grabbing shrink-0 p-1 rounded-md transition-colors"
        style={{ color: '#A29BFE' }}
        aria-label="Drag to reorder"
      >
        <GripVertical className="size-5" />
      </button>

      {/* Name + category */}
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <span className="font-semibold text-sm truncate" style={{ color: '#2D3436' }}>
          {provider.name}
        </span>
        <span
          className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize shrink-0"
          style={{ backgroundColor: catStyle.bg, color: catStyle.color }}
        >
          {provider.category}
        </span>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-xs shrink-0">
        <span style={{ color: '#636E72' }}>
          <span className="font-semibold" style={{ color: '#2D3436' }}>
            {provider.credit_cost_per_lookup}
          </span>{' '}
          cr/lookup
        </span>
        <span className="font-semibold" style={{ color: hitColor }}>
          {(provider.avg_hit_rate * 100).toFixed(0)}% hit
        </span>
      </div>
    </div>
  )
}

export function WaterfallEditor({
  providers,
  onSave,
}: {
  providers: Provider[]
  onSave: (ordered: string[]) => void
}) {
  const [items, setItems] = useState<Provider[]>(providers)
  const [saved, setSaved] = useState(false)

  const sensors = useSensors(useSensor(PointerSensor))

  // Calculate potential savings vs. optimal order
  const currentCost = calcWaterfallCost(items)
  const optimalOrder = [...items].sort(
    (a, b) => b.avg_hit_rate / b.credit_cost_per_lookup - a.avg_hit_rate / a.credit_cost_per_lookup
  )
  const optimalCost = calcWaterfallCost(optimalOrder)
  const savingsPct = currentCost > 0 ? Math.max(0, Math.round(((currentCost - optimalCost) / currentCost) * 100)) : 0

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      setItems(prev => {
        const oldIndex = prev.findIndex(p => p.name === active.id)
        const newIndex = prev.findIndex(p => p.name === over.id)
        return arrayMove(prev, oldIndex, newIndex)
      })
      setSaved(false)
    }
  }

  function handleSave() {
    onSave(items.map(p => p.name))
    setSaved(true)
  }

  return (
    <div className="space-y-4">
      {/* Savings card */}
      <div
        className="flex items-center gap-3 p-4 rounded-xl"
        style={{
          background: 'linear-gradient(135deg, #EDE9FF 0%, #FFF0EB 100%)',
          border: '1px solid #D6CCFF',
        }}
      >
        <div
          className="flex items-center justify-center w-9 h-9 rounded-full shrink-0"
          style={{ backgroundColor: '#6C5CE7' }}
        >
          <Zap className="size-4 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold" style={{ color: '#2D3436' }}>
            {savingsPct > 0
              ? `Reorder for ~${savingsPct}% credit savings`
              : 'Waterfall order is already optimised'}
          </p>
          <p className="text-xs mt-0.5" style={{ color: '#636E72' }}>
            Sort by hit-rate ÷ cost to minimise credits per successful enrichment.
          </p>
        </div>
        {savingsPct > 0 && (
          <button
            className="text-xs font-semibold shrink-0 px-3 py-1.5 rounded-full transition-opacity hover:opacity-80"
            style={{ backgroundColor: '#6C5CE7', color: '#fff' }}
            onClick={() => {
              setItems(optimalOrder)
              setSaved(false)
            }}
          >
            Auto-sort
          </button>
        )}
      </div>

      {/* Sortable list */}
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <SortableContext items={items.map(p => p.name)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {items.map((provider, index) => (
              <SortableItem key={provider.name} provider={provider} index={index} />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <div className="flex items-center gap-3 pt-1">
        <Button
          onClick={handleSave}
          className="rounded-full px-6"
          style={{ backgroundColor: '#6C5CE7', color: '#fff' }}
        >
          Save Order
        </Button>
        {saved && (
          <span className="text-sm font-medium" style={{ color: '#00D2A0' }}>
            ✓ Order saved
          </span>
        )}
      </div>
    </div>
  )
}
