# Express + MongoDB + JWT로 인증 서버 흐름 이해하기

Node.js로 서버를 만들다 보면 처음에는 파일이 여러 개로 나뉘는 이유가 잘 보이지 않는다. `app.mjs`, `router`, `controller`, `data`, `middleware`, `config`, `database` 같은 이름은 익숙해지기 전까지 조금 낯설다.

이번 글에서는 Express 서버가 실행되는 순서와 회원가입, 로그인, 로그인 유지 요청이 처리되는 흐름을 하나의 인증 서버 예제로 정리해 본다.

사용한 주요 기술은 다음과 같다.

- Express: HTTP 서버와 라우팅 처리
- MongoDB: 사용자 데이터 저장
- dotenv: 환경변수 로드
- bcrypt: 비밀번호 해싱과 검증
- jsonwebtoken: JWT 발급과 검증

## 프로젝트 구조

전체 구조는 다음과 같다.

```txt
Server/
├── app.mjs
├── config.mjs
├── db/
│   └── database.mjs
├── router/
│   ├── auth.mjs
│   └── posts.mjs
├── controller/
│   └── auth.mjs
├── data/
│   └── auth.mjs
├── middleware/
│   └── auth.mjs
├── package.json
└── .env
```

각 파일의 책임을 먼저 정리하면 서버 흐름이 훨씬 잘 보인다.

| 위치 | 역할 |
| --- | --- |
| `app.mjs` | 서버의 시작점. Express 앱 생성, 미들웨어 등록, 라우터 등록, DB 연결, 서버 실행을 담당한다. |
| `config.mjs` | `.env` 값을 읽고 프로젝트에서 사용할 설정 객체를 만든다. |
| `db/database.mjs` | MongoDB 연결과 컬렉션 접근 함수를 제공한다. |
| `router/` | URL과 HTTP 메서드를 컨트롤러에 연결한다. |
| `controller/` | 요청을 받아 실제 응답 흐름을 처리한다. |
| `data/` | DB에 접근하는 함수를 모아둔다. Repository 계층에 가깝다. |
| `middleware/` | 컨트롤러 실행 전후에 끼어드는 공통 로직을 담당한다. 인증 검사 등이 여기에 들어간다. |

핵심은 역할 분리다. 라우터는 길을 안내하고, 컨트롤러는 요청을 처리하고, 데이터 계층은 DB와 대화한다. 미들웨어는 요청이 컨트롤러에 도착하기 전에 필요한 검사를 맡는다.

## 서버 실행의 시작점

개발 서버는 다음 명령어로 실행한다.

```bash
npm run dev
```

`package.json`에는 아래처럼 등록되어 있다.

```json
{
    "scripts": {
        "dev": "nodemon app.mjs"
    }
}
```

즉 서버 실행의 시작점은 `app.mjs`다.

```txt
npm run dev
  -> nodemon app.mjs
  -> app.mjs 실행
```

## app.mjs: 서버를 조립하는 파일

`app.mjs`는 Express 서버를 조립하는 중심 파일이다.

```js
import express from "express"
import { config } from "./config.mjs"
import { connectDB } from "./db/database.mjs"
import authRouter from "./router/auth.mjs"
import postsRouter from "./router/posts.mjs"

const app = express()

app.use(express.json())
app.use("/auth", authRouter)
app.use("/post", postsRouter)

app.use((req, res) => {
    res.sendStatus(404)
})

connectDB().then(() => {
    app.listen(config.host.port, () => {
        console.log("DB/웹 서버 실행 중...")
    })
}).catch(console.error)
```

이 파일에서 일어나는 일을 순서대로 풀면 다음과 같다.

```txt
1. 필요한 모듈을 import한다.
2. Express 앱 객체를 만든다.
3. JSON body를 읽기 위한 미들웨어를 등록한다.
4. /auth 라우터를 등록한다.
5. /post 라우터를 등록한다.
6. 어떤 라우터에도 걸리지 않은 요청을 404로 처리한다.
7. MongoDB에 연결한다.
8. DB 연결이 성공하면 서버를 listen 상태로 연다.
```

여기서 중요한 점은 서버를 먼저 열고 DB에 연결하는 것이 아니라, DB 연결이 성공한 뒤 서버를 연다는 점이다.

```js
connectDB().then(() => {
    app.listen(config.host.port, () => {
        console.log("DB/웹 서버 실행 중...")
    })
}).catch(console.error)
```

이 구조를 사용하면 DB 연결이 실패했는데 서버만 떠 있는 애매한 상태를 줄일 수 있다.

## config.mjs: 환경변수 관리하기

비밀키, DB 주소, 서버 포트 같은 값은 코드에 직접 적는 것보다 환경변수로 분리하는 편이 좋다.

예를 들어 다음 값들은 코드 밖에서 관리하는 것이 안전하다.

- JWT 비밀키
- JWT 만료 시간
- MongoDB 접속 주소
- 서버 포트
- bcrypt salt rounds

`dotenv`는 `.env` 파일에 적어둔 값을 Node.js의 `process.env`로 불러오는 라이브러리다.

```js
import dotenv from "dotenv"

dotenv.config()
```

현재 프로젝트의 `config.mjs`는 환경변수를 읽어 하나의 설정 객체로 내보낸다.

```js
function required(key, defaultValue=undefined){
    const value = process.env[key] || defaultValue
    if (value == null){
        throw new Error(`키 ${key}는 undefined`)
    }
    return value
}

export const config = {
    jwt: {
        secretKey: required("JWT_SECRET"),
        expiresInSec: parseInt(required("JWT_EXPIRES_SEC"))
    },
    bcrypt: {
        saltRounds: parseInt(required("BCRYPT_SALT_ROUNDS", 10))
    },
    host: {
        port: parseInt(required("HOST_PORT", 8080))
    },
    db: {
        host: required("DB_HOST")
    }
}
```

이렇게 하면 다른 파일에서 `process.env.JWT_SECRET`을 직접 쓰지 않고 아래처럼 의미 있는 이름으로 사용할 수 있다.

```js
config.jwt.secretKey
config.host.port
config.db.host
```

또한 `required()` 함수 덕분에 꼭 필요한 값이 없을 때 서버 시작 단계에서 바로 에러를 낼 수 있다. 예를 들어 `JWT_SECRET`이 없으면 JWT를 안전하게 만들 수 없으므로, 서버가 실행되기 전에 문제를 알려주는 편이 낫다.

## database.mjs: MongoDB 연결 관리하기

DB 연결은 `db/database.mjs`가 담당한다.

```js
import MongoDB from "mongodb"
import { config } from "../config.mjs"

let db

export async function connectDB(){
    return MongoDB.MongoClient.connect(config.db.host).then((client) => {
        db = client.db("Xdb")
    })
}

export function getUsers(){
    return db.collection("users")
}

export function getPosts(){
    return db.collection("posts")
}
```

`connectDB()`가 실행되면 `.env`에서 읽은 `DB_HOST` 주소로 MongoDB에 연결한다. 연결이 성공하면 `Xdb` 데이터베이스 객체를 모듈 내부의 `db` 변수에 저장한다.

그 후 다른 파일에서는 직접 MongoDB 클라이언트를 다룰 필요 없이 `getUsers()`나 `getPosts()`만 호출하면 된다.

```txt
connectDB()
  -> MongoDB 연결
  -> Xdb 데이터베이스 선택
  -> db 변수에 저장
  -> getUsers(), getPosts()로 컬렉션 접근
```

## 라우터: URL과 컨트롤러 연결하기

인증 관련 라우터는 `router/auth.mjs`에 있다.

```js
import express from "express"
import * as authController from "../controller/auth.mjs"
import { isAuth } from "../middleware/auth.mjs"

const router = express.Router()

router.post("/signup", authController.signup)
router.post("/login", authController.login)
router.get("/me", isAuth, authController.me)

export default router
```

`app.mjs`에서 이 라우터를 `/auth` 경로에 등록했기 때문에 실제 API 주소는 다음과 같이 만들어진다.

| 라우터 코드 | 실제 API |
| --- | --- |
| `router.post("/signup", ...)` | `POST /auth/signup` |
| `router.post("/login", ...)` | `POST /auth/login` |
| `router.get("/me", ...)` | `GET /auth/me` |

특히 `/auth/me`는 중간에 `isAuth` 미들웨어가 들어간다.

```js
router.get("/me", isAuth, authController.me)
```

이 코드는 다음 순서로 실행된다.

```txt
GET /auth/me 요청
  -> isAuth 실행
  -> 인증 성공 시 next()
  -> authController.me 실행
```

## 회원가입 요청 흐름

회원가입 API는 `POST /auth/signup`이다.

전체 흐름은 다음과 같다.

```txt
Client
  -> POST /auth/signup
  -> app.mjs
  -> router/auth.mjs
  -> authController.signup()
  -> data/auth.mjs
  -> MongoDB users 컬렉션
  -> bcrypt.hashSync()
  -> jwt.sign()
  -> Response
```

컨트롤러 코드는 다음 흐름을 가진다.

```js
export async function signup(req, res) {
    const { userid, password, name, email } = req.body

    const found = await authRepository.findByUserid(userid)
    if (found) {
        return res.status(409).json({ message: `${userid}이 이미 있습니다.` })
    }

    const hashed = bcrypt.hashSync(password, config.bcrypt.saltRounds)

    const user = await authRepository.createUser({
        userid, password: hashed, name, email
    })

    const token = await createJwtToken(user.id)
    res.status(201).json({ token, user })
}
```

단계별로 보면 다음과 같다.

```txt
1. req.body에서 userid, password, name, email을 꺼낸다.
2. findByUserid(userid)로 중복 사용자를 확인한다.
3. 이미 존재하면 409 Conflict를 응답한다.
4. bcrypt로 비밀번호를 해싱한다.
5. createUser()로 사용자 정보를 DB에 저장한다.
6. JWT 토큰을 만든다.
7. token과 user를 응답한다.
```

비밀번호를 저장할 때는 원문 그대로 저장하면 안 된다. 그래서 회원가입 시점에 bcrypt로 해싱한 값을 저장한다.

```js
const hashed = bcrypt.hashSync(password, config.bcrypt.saltRounds)
```

해싱은 원래 비밀번호로 되돌릴 수 없도록 만드는 처리다. 로그인할 때도 저장된 해시를 복호화하는 것이 아니라, 입력된 비밀번호와 해시가 서로 맞는지 비교한다.

## 로그인 요청 흐름

로그인 API는 `POST /auth/login`이다.

```txt
Client
  -> POST /auth/login
  -> app.mjs
  -> router/auth.mjs
  -> authController.login()
  -> findByUserid()
  -> bcrypt.compare()
  -> jwt.sign()
  -> Response
```

컨트롤러 코드는 다음과 같다.

```js
export async function login(req, res) {
    const { userid, password } = req.body

    const user = await authRepository.findByUserid(userid)
    if(!user){
        return res.status(401).json({ message: "아이디 또는 비밀번호 확인 "})
    }

    const isValidPassword = await bcrypt.compare(password, user.password)
    if(!isValidPassword){
        return res.status(401).json({ message: "아이디 또는 비밀번호 확인 "})
    }

    const token = await createJwtToken(user.id)
    res.status(200).json({ token, user })
}
```

로그인은 크게 두 가지를 확인한다.

첫 번째는 사용자가 존재하는지다.

```js
const user = await authRepository.findByUserid(userid)
if(!user){
    return res.status(401).json({ message: "아이디 또는 비밀번호 확인 "})
}
```

두 번째는 입력한 비밀번호가 DB에 저장된 해시와 일치하는지다.

```js
const isValidPassword = await bcrypt.compare(password, user.password)
if(!isValidPassword){
    return res.status(401).json({ message: "아이디 또는 비밀번호 확인 "})
}
```

로그인 실패 메시지를 “아이디가 없습니다”와 “비밀번호가 틀렸습니다”로 나누지 않는 것도 좋은 습관이다. 공격자가 어떤 아이디가 실제로 존재하는지 추측하기 어려워진다.

로그인이 성공하면 JWT를 발급한다.

```js
const token = await createJwtToken(user.id)
res.status(200).json({ token, user })
```

## JWT 토큰 만들기

현재 토큰 생성 함수는 다음과 같다.

```js
async function createJwtToken(id) {
    return jwt.sign({ id }, config.jwt.secretKey, {
        expiresIn: config.jwt.expiresInSec
    })
}
```

JWT payload에는 사용자 id가 들어간다.

```js
{ id }
```

이 토큰을 받은 클라이언트는 이후 인증이 필요한 요청에서 `Authorization` 헤더에 토큰을 담아 보낸다.

```txt
Authorization: Bearer 토큰값
```

서버는 이 토큰을 검증해서 “이 요청이 어떤 사용자로부터 온 것인지” 판단할 수 있다.

## 로그인 유지 요청 흐름

로그인 유지 확인 API는 `GET /auth/me`이다.

```js
router.get("/me", isAuth, authController.me)
```

이 API는 컨트롤러 전에 인증 미들웨어가 먼저 실행된다.

```txt
Client
  -> GET /auth/me
  -> Authorization: Bearer token
  -> isAuth 미들웨어
  -> authController.me()
  -> findById()
  -> Response
```

컨트롤러는 `req.id`를 사용한다.

```js
export async function me(req, res) {
    const user = await authRepository.findById(req.id)
    if(!user){
        return res.status(404).json({ message: "일치하는 사용자가 없음" })
    }
    res.status(200).json({ token: req.token, userid: user.userid })
}
```

여기서 중요한 점은 `req.id`가 원래 Express 요청 객체에 자동으로 들어 있는 값이 아니라는 것이다. 인증 미들웨어가 JWT를 검증한 뒤 직접 넣어줘야 한다.

완성된 인증 미들웨어는 보통 다음 흐름을 가진다.

```txt
1. Authorization 헤더를 읽는다.
2. Bearer 토큰 형식인지 확인한다.
3. 토큰만 분리한다.
4. jwt.verify()로 토큰을 검증한다.
5. 검증 실패 시 401을 응답한다.
6. 검증 성공 시 req.id와 req.token을 저장한다.
7. next()로 다음 컨트롤러에 넘긴다.
```

예상 코드는 다음과 비슷하다.

```js
import jwt from "jsonwebtoken"
import { config } from "../config.mjs"

const AUTH_ERROR = { message: "인증에러" }

export const isAuth = async (req, res, next) => {
    const authHeader = req.get("Authorization")

    if (!(authHeader && authHeader.startsWith("Bearer "))) {
        return res.status(401).json(AUTH_ERROR)
    }

    const token = authHeader.split(" ")[1]

    jwt.verify(token, config.jwt.secretKey, (error, decoded) => {
        if (error) {
            return res.status(401).json(AUTH_ERROR)
        }

        req.id = decoded.id
        req.token = token
        next()
    })
}
```

현재 프로젝트의 `isAuth`는 아직 완성 전이다.

```js
export const isAuth = async (req, res, next) => {
    const authHeader = req.get("Authorization")
    console.log(authHeader)

    next()
}
```

지금은 Authorization 헤더를 출력하고 바로 `next()`를 호출한다. 즉 토큰이 없어도 다음 컨트롤러로 넘어갈 수 있다. 실제 인증 보호가 필요하다면 `jwt.verify()`를 이용한 검증 로직을 반드시 추가해야 한다.

## data 계층: DB 접근 로직 분리하기

사용자 관련 DB 접근은 `data/auth.mjs`에 모여 있다.

```js
import MongoDB from "mongodb"
import { getUsers } from "../db/database.mjs"

const ObjectId = MongoDB.ObjectId

export async function findByUserid(userid) {
    return getUsers().find({ userid }).next().then(mapOptionalUser)
}

export async function createUser(user) {
    return getUsers().insertOne(user).then((result) => result.insertedId.toString())
}

export async function findById(id){
    return getUsers().find({ _id: new ObjectId(id) }).next().then(mapOptionalUser)
}

function mapOptionalUser(user) {
    return user ? { ...user, id: user._id.toString() } : user
}
```

컨트롤러가 직접 `getUsers().find(...)`를 계속 작성해도 동작은 한다. 하지만 그렇게 하면 컨트롤러가 요청 처리와 DB 세부 구현을 동시에 알게 된다.

`data/auth.mjs`처럼 DB 접근을 분리하면 컨트롤러는 더 읽기 쉬워진다.

```js
const user = await authRepository.findByUserid(userid)
```

MongoDB의 `_id`는 일반 문자열이 아니라 `ObjectId` 타입이다. 그래서 문자열 id로 사용자를 찾을 때는 `new ObjectId(id)`로 변환해야 한다.

```js
getUsers().find({ _id: new ObjectId(id) })
```

그리고 응답이나 JWT에서 다루기 편하도록 `_id`를 문자열 `id`로 바꿔준다.

```js
function mapOptionalUser(user) {
    return user ? { ...user, id: user._id.toString() } : user
}
```

## 서버 실행 흐름 한 장 요약

전체 서버 실행 순서는 다음처럼 정리할 수 있다.

```txt
npm run dev
  -> app.mjs 실행
  -> config.mjs 실행
      -> dotenv.config()
      -> .env 값을 process.env로 로드
      -> config 객체 생성
  -> Express 앱 생성
  -> express.json() 등록
  -> /auth 라우터 등록
  -> /post 라우터 등록
  -> 404 처리 등록
  -> connectDB()
      -> MongoDB 연결
      -> Xdb 선택
      -> db 변수 저장
  -> app.listen()
  -> 서버 요청 대기 시작
```

요청 처리 흐름은 다음처럼 외우면 된다.

```txt
클라이언트 요청
  -> app.mjs
  -> router
  -> middleware
  -> controller
  -> data/repository
  -> database
  -> response
```

인증 요청에 적용하면 다음과 같다.

```txt
회원가입
POST /auth/signup
  -> signup()
  -> 중복 체크
  -> 비밀번호 해싱
  -> DB 저장
  -> JWT 발급
  -> 응답

로그인
POST /auth/login
  -> login()
  -> 사용자 조회
  -> 비밀번호 비교
  -> JWT 발급
  -> 응답

로그인 유지
GET /auth/me
  -> isAuth()
  -> JWT 검증
  -> req.id 저장
  -> me()
  -> 사용자 조회
  -> 응답
```

## 현재 코드에서 개선해야 할 부분

학습용 코드라서 흐름을 이해하는 데는 충분하지만, 실제로 안정적으로 동작하려면 몇 가지를 손봐야 한다.

### 1. 회원가입 응답이 두 번 전송됨

현재 `signup` 함수에는 응답을 두 번 보내는 코드가 있다.

```js
res.status(201).json({ token, user })

res.status(201).json({ user })
```

HTTP 요청 하나에는 응답도 한 번만 보내야 한다. 두 번째 응답은 제거해야 한다.

```js
res.status(201).json({ token, user })
```

### 2. createUser 반환값과 user.id 사용이 맞지 않음

`createUser()`는 현재 사용자 객체가 아니라 id 문자열만 반환한다.

```js
export async function createUser(user) {
    return getUsers().insertOne(user).then((result) => result.insertedId.toString())
}
```

그런데 컨트롤러에서는 객체처럼 사용한다.

```js
const user = await authRepository.createUser({
    userid, password: hashed, name, email
})

const token = await createJwtToken(user.id)
```

이 경우 `user.id`는 undefined가 될 수 있다. 다음처럼 변수명을 명확히 바꾸는 편이 낫다.

```js
const userId = await authRepository.createUser({
    userid,
    password: hashed,
    name,
    email
})

const token = await createJwtToken(userId)
res.status(201).json({ token, userid, name, email })
```

또 다른 방법은 `createUser()`가 저장된 사용자 객체를 반환하도록 Repository 함수를 수정하는 것이다.

### 3. 인증 미들웨어가 아직 토큰을 검증하지 않음

현재 `isAuth`는 헤더를 출력한 뒤 바로 `next()`를 호출한다.

```js
const authHeader = req.get("Authorization")
console.log(authHeader)

next()
```

인증 미들웨어라면 토큰이 없거나 잘못된 경우 요청을 막아야 한다. 따라서 다음 처리가 필요하다.

```txt
Authorization 헤더 확인
  -> Bearer 형식 확인
  -> 토큰 분리
  -> jwt.verify()
  -> 실패 시 401
  -> 성공 시 req.id 저장
  -> next()
```

## 마무리

Express 서버는 결국 “요청이 어디로 들어오고, 어떤 파일을 거쳐, 어디에서 응답이 만들어지는지”를 이해하는 것이 핵심이다.

이 프로젝트의 흐름은 다음 문장으로 요약할 수 있다.

```txt
config가 설정을 준비하고,
app이 서버를 조립하고,
router가 요청의 길을 찾고,
middleware가 중간 검사를 하고,
controller가 요청을 처리하고,
data 계층이 DB와 대화한다.
```

처음에는 파일이 많아 보이지만, 각 파일의 책임이 분리되면 오히려 서버 구조가 더 잘 읽힌다. 특히 인증 서버에서는 bcrypt로 비밀번호를 보호하고, JWT로 로그인 상태를 확인하며, 미들웨어로 보호된 API를 관리하는 흐름을 잡는 것이 중요하다.
