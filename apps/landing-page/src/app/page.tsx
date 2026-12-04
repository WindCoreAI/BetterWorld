import Audiences from "@/components/Audiences";
import Domains from "@/components/Domains";
import Footer from "@/components/Footer";
import Goals from "@/components/Goals";
import Guardrails from "@/components/Guardrails";
import Hero from "@/components/Hero";
import HowItWorks from "@/components/HowItWorks";
import Navbar from "@/components/Navbar";
import ProblemSection from "@/components/ProblemSection";
import Status from "@/components/Status";
import TakePart from "@/components/TakePart";
import { fetchLiveNumbers } from "@/lib/liveNumbers";
import { primaryAction, readSettings } from "@/lib/site";

export default async function Home() {
  const settings = readSettings();
  // Null unless a public instance is configured and answered just now.
  const numbers = await fetchLiveNumbers(settings.apiUrl);

  return (
    <>
      <Navbar action={primaryAction(settings)} />
      <main id="content">
        <Hero settings={settings} />
        <ProblemSection />
        <HowItWorks />
        <Guardrails />
        <Audiences settings={settings} />
        <Domains />
        <Status settings={settings} numbers={numbers} />
        <Goals />
        <TakePart settings={settings} />
      </main>
      <Footer settings={settings} />
    </>
  );
}
