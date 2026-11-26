import {
  BatteryMedium, Beer, Candy, Cigarette, CircleDot, Coffee, Container, CupSoda, Droplet, Flame, FlaskRound, GlassWater, IceCreamCone,
  Martini, Milk, Package, Pizza, Popcorn, Receipt, Shirt, ShoppingBag, Sticker, StickyNote, ThermometerSun, Trash2, Utensils, Wind,
  Wine, Zap,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  BatteryMedium, Beer, Candy, Cigarette, CircleDot, Coffee, Container, CupSoda, Droplet, Flame, FlaskRound, GlassWater, IceCreamCone,
  Martini, Milk, Package, Pizza, Popcorn, Receipt, Shirt, ShoppingBag, Sticker, StickyNote, ThermometerSun, Trash2, Utensils, Wind,
  Wine, Zap,
};

export default function ItemIcon({ name, className }: { name: string; className?: string }) {
  const I = ICONS[name] ?? Trash2;
  return <I className={className} strokeWidth={2} aria-hidden />;
}
