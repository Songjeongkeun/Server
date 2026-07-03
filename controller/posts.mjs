import * as postRepository from "../data/posts.mjs"

// 포스트를 작성하는 함수
export async function createPost(req, res) {
    const { text } = req.body
    const post = await postRepository.create(text, req.id)
    res.status(201).json(post)
}

// 모든 포스트를 가져오는 함수
export async function getPosts(req, res) {
    const userid = req.query.userid
    const data = await (userid ? postRepository.getAllByUserid(userid) : postRepository.getAll())
    res.status(200).json(data)
}

// id로 포스트를 가져오는 함수
export async function getPost(req, res){
    const id   = req.params.id
    const post = await postRepository.getById(id)

    if(post){
        res.status(200).json(post)
    }else{
        res.ststus(404).json({ message: `${id}의 포스트가 없습니다.`})
    }
}


// 포스트를 변경하는 함수
// export async function updatePost(req, res){
//     const id = req.params.id
//     const { text } = req.body
//     const post = await postRepository.update(id, text)

//     if(post){
//         res.status(200).json(post)
//     }else{
//         res.status(404).json({ message: `수정할 포스트의 ${id}가 없습니다.`})
//     }
// }

export async function updatePost(req, res){
    const id = req.params.id
    const text = req.body.text
    const post = await postRepository.getById(id)
    if(!post){
        return res.status(4040).json({ message: `${id}의 포스트가 없습니다.`})
    }
    if (post.idx !== req.id){
        return res.sendStatus(403)
    }
    const updated = await postRepository.update(id, text)
    res.status(200).json(updated)
}

// id에 대한 포스트를 삭제하는 함수
export async function deletePost(req, res){
    const id = req.params.id
    const post = await postRepository.getById(id)
    if(!post){
        res.status(404).json({ message: `해당 ${id}의 포스트가 없습니다.`})
    }
    if(post.idx !== req.id){
        return res.sendStatus(403)
    }
    await postRepository.remove(id)
    res.sendStatus(204)
}