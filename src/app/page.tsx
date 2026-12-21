import { HomePage } from "@/components/home-page";
import { fetchInitialPortfolioData } from "@/lib/portfolio-items-server";

export const revalidate = 300;

export default async function Home() {
  const initialPortfolio = await fetchInitialPortfolioData();
  return <HomePage initialPortfolio={initialPortfolio} />;
}
