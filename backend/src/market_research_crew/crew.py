from crewai import Agent, Crew, Process, Task, LLM
from crewai.project import CrewBase, agent, crew, task
from crewai.agents.agent_builder.base_agent import BaseAgent
from crewai.tools import BaseTool
from pydantic import BaseModel, Field
from typing import Type, List
from dotenv import load_dotenv
from pathlib import Path
import os

# Resolve .env relative to THIS file (crew.py -> market_research_crew -> src -> backend)
_env_path = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(_env_path)


# ---- 100% Free Web Search Tool (No API Key Required) ---- #
class DuckDuckGoSearchInput(BaseModel):
    """Input schema for DuckDuckGo search."""
    query: str = Field(description="Search query to find market, industry, competitor, or pricing information.")


class DuckDuckGoSearchTool(BaseTool):
    name: str = "Web Search Tool"
    description: str = (
        "Search the web for real-time market data, competitor analysis, "
        "customer pain points, industry trends, and business intelligence."
    )
    args_schema: Type[BaseModel] = DuckDuckGoSearchInput

    def _run(self, query: str) -> str:
        try:
            from duckduckgo_search import DDGS
            with DDGS() as ddgs:
                results = list(ddgs.text(query, max_results=5))
                if not results:
                    return "No relevant search results found."
                formatted = []
                for r in results:
                    title = r.get("title", "")
                    link = r.get("href", "")
                    body = r.get("body", "")
                    formatted.append(f"Title: {title}\nURL: {link}\nSnippet: {body}")
                return "\n\n---\n\n".join(formatted)
        except Exception as e:
            return f"Error performing web search: {e}"


# If SERPER_API_KEY is provided and user wants Serper, use it; otherwise use DuckDuckGo (free, no key)
serper_key = os.getenv("SERPER_API_KEY", "").strip()
if serper_key and serper_key != "your_serper_api_key_here":
    try:
        from crewai_tools import SerperDevTool
        web_search_tool = SerperDevTool()
    except Exception:
        web_search_tool = DuckDuckGoSearchTool()
else:
    web_search_tool = DuckDuckGoSearchTool()

toolkit = [web_search_tool]

import litellm
import time
import re

# Patch litellm.completion to automatically handle Groq TPM rate limits transparently
_orig_completion = getattr(litellm, "_orig_completion_patched", litellm.completion)
litellm._orig_completion_patched = _orig_completion

def _safe_groq_completion(*args, **kwargs):
    max_retries = 6
    for attempt in range(max_retries):
        try:
            return _orig_completion(*args, **kwargs)
        except Exception as e:
            err_str = str(e)
            if ("RateLimitError" in type(e).__name__ or "rate_limit" in err_str.lower() or "429" in err_str) and attempt < max_retries - 1:
                match = re.search(r"try again in ([\d\.]+)s", err_str, re.IGNORECASE)
                delay = float(match.group(1)) + 1.5 if match else 15.0
                print(f"[RateLimit Safe Guard] Groq TPM limit hit. Pausing {delay:.1f}s before retry ({attempt+1}/{max_retries})...")
                time.sleep(delay)
            else:
                raise e
    return _orig_completion(*args, **kwargs)

litellm.completion = _safe_groq_completion

def get_llm():
    """Retrieve and configure the Groq LLM with the latest environment variables."""
    _env_path = Path(__file__).resolve().parents[2] / ".env"
    load_dotenv(_env_path, override=True)

    groq_api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_api_key or groq_api_key == "your_groq_api_key_here":
        raise ValueError(
            "GROQ_API_KEY is not set or still contains the placeholder in backend/.env. "
            "Please paste your real Groq API key (starts with gsk_...) in backend/.env and save the file."
        )

    # Set in environment for LiteLLM as well
    os.environ["GROQ_API_KEY"] = groq_api_key

    groq_model = os.getenv("MODEL", "qwen/qwen3.8-27b").strip()
    return LLM(
        model=f"groq/{groq_model}",
        api_key=groq_api_key,
        max_tokens=1500,
        num_retries=6,
    )


# define the crew class
@CrewBase
class MarketResearchCrew():
    """MarketResearchCrew crew"""

    agents: List[BaseAgent]
    tasks: List[Task]

    # define the path for configuration files
    agents_config = "config/agents.yaml"
    tasks_config = "config/tasks.yaml"

    # ========== Agents ============ #

    @agent
    def market_research_Specialist(self) -> Agent:
        return Agent(
            config=self.agents_config["market_research_Specialist"],
            tools=toolkit,
            llm=get_llm(),
            verbose=True
        )

    @agent
    def competitive_intelligence_analyst(self) -> Agent:
        return Agent(
            config=self.agents_config["competitive_intelligence_analyst"],
            tools=toolkit,
            llm=get_llm(),
            verbose=True,
        )

    @agent
    def customer_insights_researcher(self) -> Agent:
        return Agent(
            config=self.agents_config["customer_insights_researcher"],
            llm=get_llm(),
            verbose=True,
        )

    @agent
    def product_strategy_advisor(self) -> Agent:
        return Agent(
            config=self.agents_config["product_strategy_advisor"],
            llm=get_llm(),
            verbose=True,
        )

    @agent
    def business_analyst(self) -> Agent:
        return Agent(
            config=self.agents_config["business_analyst"],
            llm=get_llm(),
            verbose=True,
        )

    # =================== Tasks ================#

    @task
    def market_research_task(self) -> Task:
        return Task(
            config=self.tasks_config["market_research_task"],
        )

    @task
    def competitive_intelligence_task(self) -> Task:
        return Task(
            config=self.tasks_config["competitive_intelligence_task"],
            context=[self.market_research_task()],
        )

    @task
    def customer_insights_task(self) -> Task:
        return Task(
            config=self.tasks_config["customer_insights_task"],
            context=[self.market_research_task(),
                     self.competitive_intelligence_task()],
        )

    @task
    def product_strategy_task(self) -> Task:
        return Task(
            config=self.tasks_config["product_strategy_task"],
            context=[self.market_research_task(),
                     self.competitive_intelligence_task(),
                     self.customer_insights_task()],
        )

    @task
    def business_analyst_task(self) -> Task:
        return Task(
            config=self.tasks_config["business_analyst_task"],
            context=[self.market_research_task(),
                     self.competitive_intelligence_task(),
                     self.customer_insights_task(),
                     self.product_strategy_task()],
            output_file="report/market_research_report.md"
        )

    # =============== Crew =================#
    @crew
    def crew(self) -> Crew:
        return Crew(
            agents=self.agents,
            tasks=self.tasks,
            process=Process.sequential,
            max_rpm=8,
            verbose=True,
        )
