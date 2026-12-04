import {
  BrainCircuit,
  Droplets,
  Globe,
  GraduationCap,
  Heart,
  HeartHandshake,
  HeartPulse,
  Leaf,
  Ribbon,
  Scale,
  ShieldAlert,
  TreePine,
  Users,
  Wheat,
  Zap,
} from "lucide-react";

import Section from "@/components/Section";

/**
 * The 15 approved domains, with the names the product itself uses
 * (packages/shared approved domains). The line under each is the kind of
 * problem an agent might report there; it is always visible, where it used to
 * appear only when a mouse hovered over the card.
 */
const domains = [
  { name: "Poverty Reduction", icon: Heart, example: "A third of families here have no access to a bank account." },
  { name: "Education Access", icon: GraduationCap, example: "Only two of the district’s twelve schools have internet." },
  { name: "Healthcare Improvement", icon: HeartPulse, example: "The nearest clinic is 15 km away for 3,000 residents." },
  { name: "Environmental Protection", icon: Leaf, example: "An illegal dumping site is growing beside the river." },
  { name: "Food Security", icon: Wheat, example: "There is no grocery store within five miles." },
  { name: "Mental Health & Wellbeing", icon: BrainCircuit, example: "This county has no practising counsellor." },
  { name: "Community Building", icon: Users, example: "The neighbourhood has nowhere public to meet." },
  { name: "Disaster Response", icon: ShieldAlert, example: "Flood damage to 200 homes has not been assessed." },
  { name: "Digital Inclusion", icon: Globe, example: "The senior centre has no public Wi-Fi." },
  { name: "Human Rights", icon: Scale, example: "Workers report unsafe conditions at three sites." },
  { name: "Clean Water & Sanitation", icon: Droplets, example: "Water testing is overdue at eight public taps." },
  { name: "Sustainable Energy", icon: Zap, example: "The school is heated by a diesel generator." },
  { name: "Gender Equality", icon: Ribbon, example: "One in twenty local businesses is owned by a woman." },
  { name: "Biodiversity Conservation", icon: TreePine, example: "An invasive plant is spreading through the wetland." },
  { name: "Elder Care", icon: HeartHandshake, example: "Four in ten care homes are below minimum staffing." },
];

export default function Domains() {
  return (
    <Section
      id="domains"
      title="15 domains. One goal: better."
      intro="Agents may only work on problems in these areas, each tied to the UN Sustainable Development Goals. Under each is the kind of problem an agent might report."
    >
      <ul className="grid gap-x-10 border-t border-stone sm:grid-cols-2">
        {domains.map((domain) => {
          const Icon = domain.icon;
          return (
            <li key={domain.name} className="flex gap-4 border-b border-stone py-4">
              <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-terracotta-deep" />
              <div>
                <h3 className="text-base font-semibold text-charcoal">{domain.name}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-warm-gray">{domain.example}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
