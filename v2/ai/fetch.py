import hashlib, pathlib, urllib.request
root=pathlib.Path("models")
root.mkdir(exist_ok=True)
for path,digest in [
 ("tokenizer.json","be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037"),
 ("onnx/model.onnx","6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452")]:
    dest=root/path.split("/")[-1]
    for attempt in range(3):
        try:
            urllib.request.urlretrieve("https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/"+path,dest)
            if hashlib.sha256(dest.read_bytes()).hexdigest()!=digest: raise ValueError("model checksum changed")
            break
        except Exception:
            if attempt==2: raise
