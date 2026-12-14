import {
  ShoppingBasket, Home, Zap, Droplets, Wifi, Fuel, HeartPulse, GraduationCap,
  UtensilsCrossed, Shirt, Sofa, Gift, PiggyBank, Shapes, type LucideIcon,
  Car, Baby, Plane, Coffee, Dumbbell, PawPrint, Wrench, BookOpen,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  ShoppingBasket, Home, Zap, Droplets, Wifi, Fuel, HeartPulse, GraduationCap,
  UtensilsCrossed, Shirt, Sofa, Gift, PiggyBank, Shapes, Car, Baby, Plane, Coffee,
  Dumbbell, PawPrint, Wrench, BookOpen,
};

export const CATEGORY_COLORS = Array.from({ length: 14 }, (_, i) => `var(--cat-${i + 1})`);

export interface Category {
  id: string;
  en: string;
  ar: string;
  icon: string;
  color: string;
  /** Monthly budget in USD */
  budget: number;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "groceries", en: "Groceries", ar: "البقالة والسوبرماركت", icon: "ShoppingBasket", color: "var(--cat-1)", budget: 550 },
  { id: "housing", en: "Rent / Housing", ar: "الإيجار والسكن", icon: "Home", color: "var(--cat-2)", budget: 600 },
  { id: "electricity", en: "Electricity & Generator", ar: "الكهرباء والمولّد", icon: "Zap", color: "var(--cat-3)", budget: 180 },
  { id: "water", en: "Water", ar: "المياه", icon: "Droplets", color: "var(--cat-4)", budget: 40 },
  { id: "internet", en: "Internet & Phone", ar: "الإنترنت والهاتف", icon: "Wifi", color: "var(--cat-5)", budget: 70 },
  { id: "fuel", en: "Fuel & Transport", ar: "البنزين والتنقّل", icon: "Fuel", color: "var(--cat-6)", budget: 220 },
  { id: "health", en: "Health", ar: "الصحة", icon: "HeartPulse", color: "var(--cat-7)", budget: 120 },
  { id: "education", en: "Education", ar: "التعليم", icon: "GraduationCap", color: "var(--cat-8)", budget: 250 },
  { id: "eating", en: "Eating Out", ar: "المطاعم", icon: "UtensilsCrossed", color: "var(--cat-9)", budget: 150 },
  { id: "clothing", en: "Clothing", ar: "الملابس", icon: "Shirt", color: "var(--cat-10)", budget: 100 },
  { id: "home", en: "Home & Furniture", ar: "البيت والأثاث", icon: "Sofa", color: "var(--cat-11)", budget: 80 },
  { id: "family", en: "Family & Gifts", ar: "العائلة والهدايا", icon: "Gift", color: "var(--cat-12)", budget: 90 },
  { id: "savings", en: "Savings", ar: "الادّخار", icon: "PiggyBank", color: "var(--cat-13)", budget: 300 },
  { id: "other", en: "Other", ar: "أخرى", icon: "Shapes", color: "var(--cat-14)", budget: 60 },
];
