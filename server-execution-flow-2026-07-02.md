# 서버 실행 순서 정리

## 1. 서버를 실행하면 가장 먼저 app.mjs가 시작된다

개발 서버는 보통 아래 명령어로 실행한다.

```bash
npm run dev
```

`package.json`에는 다음 스크립트가 있다.

```json
"dev": "nodemon app.mjs"
```

즉 서버 실행의 시작점은 `app.mjs`이다.

```txt
npm run dev
  -> nodemon app.mjs
  -> app.mjs 실행
```

## 2. app.mjs에서 필요한 모듈들을 불러온다

`app.mjs` 상단에서는 서버 실행에 필요한 파일들을 import한다.

```js
import express from "express"
import { config } from "./config.mjs"
import { connectDB } from "./db/database.mjs"
import authRouter from "./router/auth.mjs"
import postsRouter from "./router/posts.mjs"
```

이때 중요한 점은 `config.mjs`를 import하는 순간 환경변수 설정도 같이 준비된다는 것이다.

실행 흐름은 다음과 같다.

```txt
app.mjs
  -> config.mjs 불러오기
  -> db/database.mjs 불러오기
  -> router/auth.mjs 불러오기
  -> router/posts.mjs 불러오기
```

## 3. config.mjs에서 환경변수를 읽는다

`config.mjs`에서는 먼저 `dotenv`를 실행한다.

```js
import dotenv from "dotenv"

dotenv.config()
```

`dotenv.config()`가 실행되면 `.env` 파일에 적어둔 값들이 `process.env`에 들어간다.

예를 들면 다음과 같은 값들이다.

```txt
JWT_SECRET
JWT_EXPIRES_SEC
BCRYPT_SALT_ROUNDS
HOST_PORT
DB_HOST
```

그 다음 `required()` 함수로 반드시 필요한 설정값이 있는지 확인하고, `config` 객체로 정리한다.

```js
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

정리하면 이 단계의 역할은 다음과 같다.

```txt
.env 파일
  -> dotenv.config()
  -> process.env
  -> config 객체
```

이후 다른 파일들은 `process.env`를 직접 쓰지 않고 `config.jwt.secretKey`, `config.db.host`처럼 사용한다.

## 4. Express 앱 객체를 만든다

다시 `app.mjs`로 돌아오면 Express 앱을 만든다.

```js
const app = express()
```

이 `app` 객체가 서버의 중심이다. 앞으로 미들웨어, 라우터, 404 처리, 서버 실행 설정이 모두 이 객체에 등록된다.

## 5. JSON body를 읽을 수 있도록 미들웨어를 등록한다

```js
app.use(express.json())
```

클라이언트가 다음처럼 JSON 데이터를 보내면,

```json
{
    "userid": "test",
    "password": "1234"
}
```

Express는 이 데이터를 자동으로 JavaScript 객체로 바꿔서 `req.body`에 넣어준다.

그래서 컨트롤러에서 아래처럼 사용할 수 있다.

```js
const { userid, password } = req.body
```

이 미들웨어가 없으면 `req.body`가 비어 있거나 undefined가 될 수 있다.

## 6. 라우터를 등록한다

`app.mjs`에서는 인증 라우터와 게시글 라우터를 등록한다.

```js
app.use("/auth", authRouter)
app.use("/post", postsRouter)
```

이 뜻은 다음과 같다.

```txt
/auth로 시작하는 요청
  -> router/auth.mjs가 처리

/post로 시작하는 요청
  -> router/posts.mjs가 처리
```

예를 들어 실제 요청 주소는 이렇게 연결된다.

```txt
POST /auth/signup
  -> authRouter의 router.post("/signup", ...)

POST /auth/login
  -> authRouter의 router.post("/login", ...)

GET /auth/me
  -> authRouter의 router.get("/me", ...)
```

## 7. 404 처리 미들웨어를 마지막에 등록한다

```js
app.use((req, res) => {
    res.sendStatus(404)
})
```

이 코드는 등록된 라우터 중 어떤 것도 처리하지 못한 요청에 대해 404 응답을 보낸다.

중요한 점은 이 코드가 라우터 등록보다 뒤에 있어야 한다는 것이다.

```txt
1. /auth 라우터 확인
2. /post 라우터 확인
3. 그래도 없으면 404 응답
```

만약 404 처리가 라우터보다 앞에 있으면, 정상 API 요청도 라우터까지 가지 못하고 바로 404가 될 수 있다.

## 8. MongoDB에 먼저 연결한다

서버는 바로 열리지 않고, 먼저 DB 연결을 시도한다.

```js
connectDB().then(() => {
    app.listen(config.host.port, () => {
        console.log("DB/웹 서버 실행 중...")
    })
}).catch(console.error)
```

`connectDB()`는 `db/database.mjs`에 있다.

```js
export async function connectDB(){
    return MongoDB.MongoClient.connect(config.db.host).then((client) => {
        db = client.db("Xdb")
    })
}
```

실행 흐름은 다음과 같다.

```txt
connectDB()
  -> config.db.host에 있는 MongoDB 주소로 연결
  -> MongoClient 생성
  -> Xdb 데이터베이스 선택
  -> db 변수에 저장
```

이렇게 DB 연결을 먼저 해두면, 이후 요청에서 `getUsers()`나 `getPosts()`로 컬렉션에 접근할 수 있다.

```js
export function getUsers(){
    return db.collection("users")
}

export function getPosts(){
    return db.collection("posts")
}
```

## 9. DB 연결이 성공하면 웹 서버를 연다

DB 연결이 성공하면 `app.listen()`이 실행된다.

```js
app.listen(config.host.port, () => {
    console.log("DB/웹 서버 실행 중...")
})
```

이때 `config.host.port`는 `.env`의 `HOST_PORT` 값이다. 값이 없다면 기본값으로 8080을 사용한다.

정리하면 서버 시작 순서는 다음과 같다.

```txt
npm run dev
  -> app.mjs 실행
  -> config.mjs에서 환경변수 준비
  -> Express 앱 생성
  -> express.json() 등록
  -> /auth 라우터 등록
  -> /post 라우터 등록
  -> 404 처리 등록
  -> MongoDB 연결
  -> DB 연결 성공
  -> app.listen()
  -> 서버 요청 대기 시작
```

## 10. 회원가입 요청 처리 순서

클라이언트가 회원가입 요청을 보낸다고 가정한다.

```txt
POST /auth/signup
```

전체 흐름은 다음과 같다.

```txt
Client
  -> app.mjs
  -> /auth 라우터
  -> router/auth.mjs
  -> signup 컨트롤러
  -> data/auth.mjs
  -> MongoDB users 컬렉션
  -> bcrypt
  -> JWT 생성
  -> 응답
```

조금 더 자세히 보면 다음 순서이다.

```txt
1. 클라이언트가 POST /auth/signup 요청
2. app.mjs의 app.use("/auth", authRouter)가 요청을 authRouter로 넘김
3. router/auth.mjs의 router.post("/signup", authController.signup)가 실행됨
4. signup 함수가 req.body에서 userid, password, name, email을 꺼냄
5. authRepository.findByUserid(userid)로 중복 회원을 확인함
6. 이미 있으면 409 응답
7. 없으면 bcrypt.hashSync()로 비밀번호를 해싱함
8. authRepository.createUser()로 users 컬렉션에 저장함
9. createJwtToken()으로 JWT 토큰을 생성함
10. 클라이언트에게 회원가입 성공 응답을 보냄
```

코드 연결은 다음과 같다.

```txt
router.post("/signup", authController.signup)
  -> signup()
  -> findByUserid()
  -> getUsers().find(...)
  -> bcrypt.hashSync(...)
  -> createUser()
  -> getUsers().insertOne(...)
  -> createJwtToken()
  -> jwt.sign(...)
```

현재 코드에서 주의할 점은 `signup` 함수가 응답을 두 번 보내고 있다는 것이다.

```js
res.status(201).json({ token, user })
res.status(201).json({ user })
```

응답은 한 번만 보내야 한다.

## 11. 로그인 요청 처리 순서

클라이언트가 로그인 요청을 보낸다고 가정한다.

```txt
POST /auth/login
```

전체 흐름은 다음과 같다.

```txt
Client
  -> app.mjs
  -> /auth 라우터
  -> router/auth.mjs
  -> login 컨트롤러
  -> data/auth.mjs
  -> MongoDB users 컬렉션
  -> bcrypt.compare()
  -> JWT 생성
  -> 응답
```

자세한 순서는 다음과 같다.

```txt
1. 클라이언트가 POST /auth/login 요청
2. app.mjs가 /auth 요청을 authRouter로 넘김
3. router/auth.mjs의 router.post("/login", authController.login)가 실행됨
4. login 함수가 req.body에서 userid, password를 꺼냄
5. authRepository.findByUserid(userid)로 사용자를 찾음
6. 사용자가 없으면 401 응답
7. 사용자가 있으면 bcrypt.compare()로 비밀번호를 비교함
8. 비밀번호가 틀리면 401 응답
9. 비밀번호가 맞으면 createJwtToken(user.id)로 토큰을 생성함
10. 클라이언트에게 token과 user를 응답함
```

코드 연결은 다음과 같다.

```txt
router.post("/login", authController.login)
  -> login()
  -> findByUserid()
  -> getUsers().find(...)
  -> bcrypt.compare(...)
  -> createJwtToken()
  -> jwt.sign(...)
```

## 12. 로그인 유지 확인 요청 처리 순서

클라이언트가 로그인 유지 확인 요청을 보낸다고 가정한다.

```txt
GET /auth/me
Authorization: Bearer 토큰값
```

라우터는 다음과 같이 되어 있다.

```js
router.get("/me", isAuth, authController.me)
```

여기서는 컨트롤러보다 미들웨어가 먼저 실행된다.

```txt
1. isAuth 실행
2. isAuth가 성공하면 next()
3. authController.me 실행
```

전체 흐름은 다음과 같다.

```txt
Client
  -> GET /auth/me
  -> app.mjs
  -> /auth 라우터
  -> router/auth.mjs
  -> isAuth 미들웨어
  -> me 컨트롤러
  -> data/auth.mjs
  -> MongoDB users 컬렉션
  -> 응답
```

완성된 인증 흐름 기준으로 보면 자세한 순서는 다음과 같다.

```txt
1. 클라이언트가 GET /auth/me 요청
2. Authorization 헤더에 Bearer 토큰을 담아 보냄
3. app.mjs가 /auth 요청을 authRouter로 넘김
4. router.get("/me", isAuth, authController.me)가 매칭됨
5. isAuth가 Authorization 헤더를 읽음
6. 토큰이 없거나 형식이 틀리면 401 응답
7. 토큰이 있으면 jwt.verify()로 검증
8. 검증 성공 시 req.id와 req.token을 저장
9. next()로 authController.me에 넘김
10. me 함수가 req.id로 사용자를 조회
11. 사용자가 없으면 404 응답
12. 사용자가 있으면 로그인 유지 성공 응답
```

현재 코드의 `isAuth`는 아직 완성 전이다.

```js
export const isAuth = async (req, res, next) => {
    const authHeader = req.get("Authorization")
    console.log(authHeader)

    next()
}
```

지금은 Authorization 헤더를 출력한 뒤 바로 `next()`를 호출한다. 실제 프로젝트에서는 토큰 검증 로직이 들어가야 한다.

## 13. 서버 실행 순서와 요청 처리 순서 한 장 요약

```txt
[서버 시작]

npm run dev
  -> app.mjs 실행
  -> config.mjs 실행
      -> dotenv.config()
      -> .env 값을 process.env로 로드
      -> config 객체 생성
  -> express 앱 생성
  -> express.json() 등록
  -> /auth 라우터 등록
  -> /post 라우터 등록
  -> 404 처리 등록
  -> connectDB()
      -> MongoDB 연결
      -> Xdb 선택
      -> db 변수 저장
  -> app.listen()
  -> 서버 대기


[회원가입 요청]

POST /auth/signup
  -> authRouter
  -> signup()
  -> findByUserid()
  -> 중복 체크
  -> bcrypt.hashSync()
  -> createUser()
  -> jwt.sign()
  -> 응답


[로그인 요청]

POST /auth/login
  -> authRouter
  -> login()
  -> findByUserid()
  -> bcrypt.compare()
  -> jwt.sign()
  -> 응답


[로그인 유지 요청]

GET /auth/me
  -> authRouter
  -> isAuth()
  -> Authorization 헤더 확인
  -> jwt.verify()
  -> req.id 저장
  -> me()
  -> findById()
  -> 응답
```

## 14. 가장 중요한 흐름만 외우기

서버 실행 순서는 이렇게 외우면 된다.

```txt
환경변수 준비
  -> Express 앱 생성
  -> 미들웨어 등록
  -> 라우터 등록
  -> DB 연결
  -> 서버 listen
```

요청 처리 순서는 이렇게 외우면 된다.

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

이 프로젝트에서는 특히 인증 요청이 다음 구조로 흘러간다.

```txt
라우터는 길 안내
컨트롤러는 요청 처리
데이터 계층은 DB 작업
미들웨어는 중간 검사
config는 설정 관리
database는 DB 연결 관리
```
