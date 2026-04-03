from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.routers import cards, dashboard, benefits, templates, reward_programs

Base.metadata.create_all(bind=engine)

app = FastAPI(title="CardWise", description="Credit Card Management Platform")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(cards.router)
app.include_router(dashboard.router)
app.include_router(benefits.router)
app.include_router(templates.router)
app.include_router(reward_programs.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
