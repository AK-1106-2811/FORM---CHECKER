"""Train set-level review models. Run from the data directory after features.mjs."""
import argparse
import json
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, ExtraTreesClassifier
from sklearn.preprocessing import StandardScaler

def balanced(labels, flags):
    return float(np.mean([np.mean(flags[labels==i]==i) for i in (0,1)]))

def fit(x,y,method):
    if method=='linear':
        scaler=StandardScaler().fit(x)
        z=np.clip(scaler.transform(x),-3,3)
        estimator=LogisticRegression(C=.08,class_weight='balanced',random_state=42).fit(z,y)
        def predict(test):
            return estimator.predict_proba(np.clip(scaler.transform(test),-3,3))[:,1]
        data=dict(mean=scaler.mean_.tolist(), scale=scaler.scale_.tolist(), weights=estimator.coef_[0].tolist(), bias=float(estimator.intercept_[0]))
    else:
        cls=RandomForestClassifier if method=='forest' else ExtraTreesClassifier
        estimator=cls(n_estimators=64,min_samples_leaf=3,max_depth=3,class_weight='balanced',random_state=42).fit(x,y)
        def predict(test):
            return estimator.predict_proba(test)[:,1]
        def export(tree,node=0):
            if tree.children_left[node]<0:
                values=tree.value[node][0]
                return float(values[1]/sum(values))
            return [int(tree.feature[node]),float(tree.threshold[node]),export(tree,tree.children_left[node]),export(tree,tree.children_right[node])]
        data=dict(trees=[export(e.tree_) for e in estimator.estimators_])
    return predict,data

def train(key,records):
    rows=[r for r in records if r['key']==key and r['subject']<=16 and r['features']]
    names=list(rows[0]['features'])
    x=np.array([[r['features'][k] for k in names] for r in rows])
    y=np.array([r['bad'] for r in rows])
    folds=np.array([r['subject']%4 for r in rows])
    side=np.array([r['view']=='side' for r in rows])
    diagonal=np.array([r['view']=='diagonal' for r in rows])
    original=np.array([not r.get('bucket') for r in rows])
    validation=side&original
    scores={}
    best=-1
    sets=[('all',np.ones_like(side)),('profile',side|diagonal),('side',side)]
    if not original.all():
        sets+=[(name+'-first',mask&original) for name,mask in sets]
    for views,subset in sets:
        for method in ['linear','forest','extra']:
            pred=np.zeros(len(rows))
            for fold in range(4):
                valid=(folds==fold)&validation
                tr=(folds!=fold)&subset
                classifier,_=fit(x[tr],y[tr],method)
                pred[valid]=classifier(x[valid])
            acc=balanced(y[validation],pred[validation]>=.5)
            scores[views+'-'+method]=round(acc,4)
            if acc>best:
                best=acc
                chosen=(views,method,subset)
    views,method,subset=chosen
    predictor,model=fit(x[subset],y[subset],method)
    model.update(names=names,method=method,views=views,size=int(subset.sum()),videos=len({r['id'] for r,used in zip(rows,subset) if used}),cv=round(best,4))
    print(key,len(rows),int(side.sum()),views,method,model['size'],model['cv'],scores,flush=True)
    return model,predictor

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--evaluate',action='store_true')
    args=ap.parse_args()
    records=json.loads(Path('vectors.json').read_text())
    records+=json.loads(Path('tailvectors.json').read_text())
    models={}
    predictions=[]
    for key in ['squat','press','push','curl']:
        model,predict=train(key,records)
        models[key]=model
        if args.evaluate:
            test=[r for r in records if r['subject']>16 and r['key']==key and r['view']=='side']
            for r in test:
                v=r['features']
                score=float(predict(np.array([[v[k] for k in model['names']]]))[0]) if v else None
                predictions.append({**r,'score':score})
            for field in ['range','rules','score']:
                valid=[r for r in predictions if r['key']==key and r[field] is not None]
                labels=np.array([r['bad'] for r in valid])
                flags=np.array([r[field]>=.5 for r in valid])
                print(field,len(valid),len(test), 'tp,fn,tn,fp',*[int(sum((flags==p)&(labels==t))) for t,p in [(1,1),(1,0),(0,0),(0,1)]], 'BA',round(balanced(labels,flags),3))
    Path('models.json').write_text(json.dumps(models,separators=(',',':')))
    if args.evaluate:
        Path('predictions.json').write_text(json.dumps(predictions))
