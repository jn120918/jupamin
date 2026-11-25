import {
  Beer, Candy, Cigarette, Coffee, Container, CupSoda, Droplet, Flame, GlassWater, IceCreamCone, Martini, Milk, Package,
  Pizza, Popcorn, Receipt, Shirt, ShoppingBag, Sticker, StickyNote, Trash2, Utensils, Wind, Wine, Zap,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Beer, Candy, Cigarette, Coffee, Container, CupSoda, Droplet, Flame, GlassWater, IceCreamCone, Martini, Milk, Package,
  Pizza, Popcorn, Receipt, Shirt, ShoppingBag, Sticker, StickyNote, Trash2, Utensils, Wind, Wine, Zap,
};

export default function ItemIcon({ name, className }: { name: string; className?: string }) {
  const I = ICONS[name] ?? Trash2;
  return <I className={className} strokeWidth={2} aria-hidden />;
}
