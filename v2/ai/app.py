import os,re
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
from fastapi import FastAPI
from pydantic import BaseModel,Field
root=Path(os.getenv('MODELS','models'))
tok=Tokenizer.from_file(str(root/'tokenizer.json'))
tok.enable_truncation(max_length=256)
tok.enable_padding()
opt=ort.SessionOptions()
opt.intra_op_num_threads=2
session=ort.InferenceSession(str(root/'model.onnx'),opt,providers=['CPUExecutionProvider'])
app=FastAPI()
def embed(lines):
    batch=tok.encode_batch(lines)
    args={k:np.array([getattr(x,v) for x in batch],dtype=np.int64) for k,v in [('input_ids','ids'),('attention_mask','attention_mask'),('token_type_ids','type_ids')]}
    out=session.run(None,{i.name:args[i.name] for i in session.get_inputs()})[0]
    vec=(out*args['attention_mask'][:,:,None]).sum(axis=1)
    return vec/np.maximum(np.linalg.norm(vec,axis=1,keepdims=True),1e-9)
class Review(BaseModel):
    requirements:str=Field(min_length=1,max_length=3000)
    delivery:str=Field(min_length=1,max_length=6000)
@app.get('/health')
def health():return {'model':'all-MiniLM-L6-v2'}
@app.post('/review')
def review(r:Review):
    req=[x.strip() for x in r.requirements.splitlines() if x.strip()][:12]
    parts=[x.strip() for x in re.split(r'[\n]+|(?<=[.!?])\s+',r.delivery) if x.strip()][:30]
    if not parts or not req:return []
    vectors=embed(req+parts)
    sims=vectors[:len(req)]@vectors[len(req):].T
    results=[]
    for title,row in zip(req,sims):
        best=int(row.argmax())
        excerpt=parts[best]
        flag=bool(re.search(r"\b(no|not|missing|without|pending|incomplete|failed|todo|cannot|never)\b|n't",excerpt,re.I))
        results.append(dict(requirement=title,excerpt=excerpt,similarity=round(float(row[best]),3),
            label='Check wording' if flag else 'Related text' if row[best]>=.55 else 'Needs evidence'))
    return results
