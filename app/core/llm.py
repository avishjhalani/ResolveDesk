import os
from dotenv import load_dotenv


load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")

def get_llm(temperature: float =0.0):
    if GROQ_API_KEY:
        from langchain_groq import ChatGroq
        return ChatGroq(
            model = "openai/gpt-oss-120b",
            temperature=temperature,
            groq_api_key =GROQ_API_KEY
        )
    else:
        raise ValueError("Neither GROQ_API_KEY nor GEMINI_API_KEY was found in .env!")



    