from app import Review,review
import json
# Tiny, hand-written smoke set. No fine-tuning or real client records.
pairs=[
 ('Add CSV download','Users can download a CSV report.',1),
 ('Support password reset','Users can reset their passwords by email.',1),
 ('Include a dark theme','Added dark theme to every page.',1),
 ('Mobile layout','The mobile layout adapts to small screens.',1),
 ('Provide a search bar','The search bar is missing.',0),
 ('Deliver a PDF invoice','The home page loads faster.',0),
 ('Send email receipts','No email receipts yet.',0),
 ('Add two-factor authentication','Charts display daily sales.',0)]
tp=fp=fn=0
for req,delivery,label in pairs:
    row=review(Review(requirements=req,delivery=delivery))[0]
    guess=row['label']=='Related text'
    tp+=int(guess and label)
    fp+=int(guess and not label)
    fn+=int(not guess and label)
print(json.dumps(dict(synthetic_pairs=len(pairs),precision=tp/max(1,tp+fp),recall=tp/max(1,tp+fn),f1=2*tp/max(1,2*tp+fp+fn))))
