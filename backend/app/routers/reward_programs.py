from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import RewardProgram
from app.schemas.schemas import RewardProgramOut, RewardProgramUpdate

router = APIRouter(prefix="/api/reward-programs", tags=["reward-programs"])


@router.get("/", response_model=list[RewardProgramOut])
def list_programs(db: Session = Depends(get_db)):
    return db.query(RewardProgram).order_by(RewardProgram.issuer, RewardProgram.name).all()


@router.get("/{program_id}", response_model=RewardProgramOut)
def get_program(program_id: int, db: Session = Depends(get_db)):
    prog = db.get(RewardProgram, program_id)
    if not prog:
        raise HTTPException(status_code=404, detail="Reward program not found")
    return prog


@router.patch("/{program_id}", response_model=RewardProgramOut)
def update_program(program_id: int, payload: RewardProgramUpdate, db: Session = Depends(get_db)):
    prog = db.get(RewardProgram, program_id)
    if not prog:
        raise HTTPException(status_code=404, detail="Reward program not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(prog, key, value)
    db.commit()
    db.refresh(prog)
    return prog


@router.post("/{program_id}/reset-valuation", response_model=RewardProgramOut)
def reset_valuation(program_id: int, db: Session = Depends(get_db)):
    """Reset user override back to default consensus valuation."""
    prog = db.get(RewardProgram, program_id)
    if not prog:
        raise HTTPException(status_code=404, detail="Reward program not found")
    prog.user_cents_per_point = None
    db.commit()
    db.refresh(prog)
    return prog
